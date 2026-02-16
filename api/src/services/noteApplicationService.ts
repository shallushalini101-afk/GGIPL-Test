import type { Prisma } from "@prisma/client";

type NoteApplicationInput = {
  noteId: string;
  applyTaxable: number;
};

type TargetTaxType = "CGST_SGST" | "IGST";

type ReplaceInput = {
  invoiceId?: string;
  travelInvoiceId?: string;
  poId: string;
  targetTaxType: TargetTaxType;
  creditNoteApplications?: NoteApplicationInput[];
  debitNoteApplications?: NoteApplicationInput[];
};

function toNumber(value: any) {
  return Number(value || 0);
}

function round2(value: number) {
  return Number(value.toFixed(2));
}

function isIgstNote(note: { igst: any }) {
  return toNumber(note.igst) > 0;
}

function taxRates(note: { taxableAmount: any; cgst: any; sgst: any; igst: any }) {
  const taxable = toNumber(note.taxableAmount);
  if (taxable <= 0) return { cgstRate: 0, sgstRate: 0, igstRate: 0 };
  return {
    cgstRate: toNumber(note.cgst) / taxable,
    sgstRate: toNumber(note.sgst) / taxable,
    igstRate: toNumber(note.igst) / taxable,
  };
}

function validateTaxTypeCompatibility(note: { igst: any }, targetTaxType: TargetTaxType, label: string) {
  const noteUsesIgst = isIgstNote(note);
  if (targetTaxType === "IGST" && !noteUsesIgst) {
    throw new Error(`${label} tax type must match invoice tax type (IGST).`);
  }
  if (targetTaxType === "CGST_SGST" && noteUsesIgst) {
    throw new Error(`${label} tax type must match invoice tax type (CGST+SGST).`);
  }
}

async function revertApplications(tx: Prisma.TransactionClient, rows: any[]) {
  for (const row of rows) {
    if (row.creditNoteId) {
      const note = await tx.creditNote.findUnique({ where: { id: row.creditNoteId } });
      if (!note) continue;
      const nextAdjustedTaxable = Math.max(0, toNumber(note.adjustedTaxableAmount) - toNumber(row.applyTaxable));
      const nextAdjustedCgst = Math.max(0, toNumber(note.adjustedCgst) - toNumber(row.appliedCgst));
      const nextAdjustedSgst = Math.max(0, toNumber(note.adjustedSgst) - toNumber(row.appliedSgst));
      const nextAdjustedIgst = Math.max(0, toNumber(note.adjustedIgst) - toNumber(row.appliedIgst));
      await tx.creditNote.update({
        where: { id: note.id },
        data: {
          adjustedTaxableAmount: nextAdjustedTaxable,
          adjustedCgst: nextAdjustedCgst,
          adjustedSgst: nextAdjustedSgst,
          adjustedIgst: nextAdjustedIgst,
          status: nextAdjustedTaxable >= toNumber(note.taxableAmount) ? "ADJUSTED" : "ISSUED",
        },
      });
    }
    if (row.debitNoteId) {
      const note = await tx.debitNote.findUnique({ where: { id: row.debitNoteId } });
      if (!note) continue;
      await tx.debitNote.update({
        where: { id: note.id },
        data: {
          adjustedTaxableAmount: Math.max(0, toNumber(note.adjustedTaxableAmount) - toNumber(row.applyTaxable)),
          adjustedCgst: Math.max(0, toNumber(note.adjustedCgst) - toNumber(row.appliedCgst)),
          adjustedSgst: Math.max(0, toNumber(note.adjustedSgst) - toNumber(row.appliedSgst)),
          adjustedIgst: Math.max(0, toNumber(note.adjustedIgst) - toNumber(row.appliedIgst)),
        },
      });
    }
  }
}

type AdjustmentTotals = {
  creditCgst: number;
  creditSgst: number;
  creditIgst: number;
  debitCgst: number;
  debitSgst: number;
  debitIgst: number;
};

export async function replaceDocumentNoteApplications(
  tx: Prisma.TransactionClient,
  input: ReplaceInput
): Promise<AdjustmentTotals> {
  const creditApps = (input.creditNoteApplications || []).filter((a) => toNumber(a.applyTaxable) > 0);
  const debitApps = (input.debitNoteApplications || []).filter((a) => toNumber(a.applyTaxable) > 0);
  const totals: AdjustmentTotals = {
    creditCgst: 0,
    creditSgst: 0,
    creditIgst: 0,
    debitCgst: 0,
    debitSgst: 0,
    debitIgst: 0,
  };

  const existingRows = await tx.noteApplication.findMany({
    where: input.invoiceId ? { invoiceId: input.invoiceId } : { travelInvoiceId: input.travelInvoiceId },
  });
  if (existingRows.length > 0) {
    await revertApplications(tx, existingRows);
    await tx.noteApplication.deleteMany({
      where: input.invoiceId ? { invoiceId: input.invoiceId } : { travelInvoiceId: input.travelInvoiceId },
    });
  }

  for (const app of creditApps) {
    const note = await tx.creditNote.findUnique({
      where: { id: app.noteId },
      include: { invoice: { select: { poId: true } } },
    });
    if (!note || note.status !== "ISSUED") {
      throw new Error("Credit note not found or not issuable.");
    }
    if (!note.invoice || note.invoice.poId !== input.poId) {
      throw new Error("Credit note does not belong to selected PO.");
    }
    validateTaxTypeCompatibility(note, input.targetTaxType, "Credit note");
    const remainingTaxable = toNumber(note.taxableAmount) - toNumber(note.adjustedTaxableAmount);
    if (toNumber(app.applyTaxable) > remainingTaxable) {
      throw new Error("Applied taxable amount exceeds remaining credit note balance.");
    }
    const rates = taxRates(note);
    const appliedCgst = round2(toNumber(app.applyTaxable) * rates.cgstRate);
    const appliedSgst = round2(toNumber(app.applyTaxable) * rates.sgstRate);
    const appliedIgst = round2(toNumber(app.applyTaxable) * rates.igstRate);
    const remainingCgst = toNumber(note.cgst) - toNumber(note.adjustedCgst);
    const remainingSgst = toNumber(note.sgst) - toNumber(note.adjustedSgst);
    const remainingIgst = toNumber(note.igst) - toNumber(note.adjustedIgst);
    if (appliedCgst > remainingCgst || appliedSgst > remainingSgst || appliedIgst > remainingIgst) {
      throw new Error("Applied GST exceeds remaining credit note GST.");
    }

    const nextAdjustedTaxable = toNumber(note.adjustedTaxableAmount) + toNumber(app.applyTaxable);
    await tx.creditNote.update({
      where: { id: note.id },
      data: {
        adjustedTaxableAmount: { increment: toNumber(app.applyTaxable) },
        adjustedCgst: { increment: appliedCgst },
        adjustedSgst: { increment: appliedSgst },
        adjustedIgst: { increment: appliedIgst },
        status: nextAdjustedTaxable >= toNumber(note.taxableAmount) ? "ADJUSTED" : "ISSUED",
      },
    });
    await tx.noteApplication.create({
      data: {
        creditNoteId: note.id,
        invoiceId: input.invoiceId,
        travelInvoiceId: input.travelInvoiceId,
        applyTaxable: toNumber(app.applyTaxable),
        appliedCgst,
        appliedSgst,
        appliedIgst,
      },
    });
    totals.creditCgst += appliedCgst;
    totals.creditSgst += appliedSgst;
    totals.creditIgst += appliedIgst;
  }

  for (const app of debitApps) {
    const note = await tx.debitNote.findUnique({
      where: { id: app.noteId },
      include: { referenceInvoice: { select: { poId: true } } },
    });
    if (!note || note.status !== "ISSUED") {
      throw new Error("Debit note not found or not issuable.");
    }
    if (!note.referenceInvoice || note.referenceInvoice.poId !== input.poId) {
      throw new Error("Debit note does not belong to selected PO.");
    }
    validateTaxTypeCompatibility(note, input.targetTaxType, "Debit note");
    const remainingTaxable = toNumber(note.taxableAmount) - toNumber(note.adjustedTaxableAmount);
    if (toNumber(app.applyTaxable) > remainingTaxable) {
      throw new Error("Applied taxable amount exceeds remaining debit note balance.");
    }
    const rates = taxRates(note);
    const appliedCgst = round2(toNumber(app.applyTaxable) * rates.cgstRate);
    const appliedSgst = round2(toNumber(app.applyTaxable) * rates.sgstRate);
    const appliedIgst = round2(toNumber(app.applyTaxable) * rates.igstRate);
    const remainingCgst = toNumber(note.cgst) - toNumber(note.adjustedCgst);
    const remainingSgst = toNumber(note.sgst) - toNumber(note.adjustedSgst);
    const remainingIgst = toNumber(note.igst) - toNumber(note.adjustedIgst);
    if (appliedCgst > remainingCgst || appliedSgst > remainingSgst || appliedIgst > remainingIgst) {
      throw new Error("Applied GST exceeds remaining debit note GST.");
    }
    await tx.debitNote.update({
      where: { id: note.id },
      data: {
        adjustedTaxableAmount: { increment: toNumber(app.applyTaxable) },
        adjustedCgst: { increment: appliedCgst },
        adjustedSgst: { increment: appliedSgst },
        adjustedIgst: { increment: appliedIgst },
      },
    });
    await tx.noteApplication.create({
      data: {
        debitNoteId: note.id,
        invoiceId: input.invoiceId,
        travelInvoiceId: input.travelInvoiceId,
        applyTaxable: toNumber(app.applyTaxable),
        appliedCgst,
        appliedSgst,
        appliedIgst,
      },
    });
    totals.debitCgst += appliedCgst;
    totals.debitSgst += appliedSgst;
    totals.debitIgst += appliedIgst;
  }

  return {
    creditCgst: round2(totals.creditCgst),
    creditSgst: round2(totals.creditSgst),
    creditIgst: round2(totals.creditIgst),
    debitCgst: round2(totals.debitCgst),
    debitSgst: round2(totals.debitSgst),
    debitIgst: round2(totals.debitIgst),
  };
}
