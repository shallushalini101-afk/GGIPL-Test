import { prisma } from "../config/prisma";
import { assertCreditNoteWithinInvoiceTotals, deriveCreditNoteTotals } from "./gstValidation";

type CreditNoteItemInput = {
  description: string;
  quantity: number;
  rate: number;
  hsnSac: string;
  amount?: number;
};

function toNumber(value: any) {
  return Number(value || 0);
}

function assertNoExplicitGstRates(items: CreditNoteItemInput[]) {
  for (const item of items) {
    const anyItem = item as any;
    if (anyItem.cgstRate != null || anyItem.sgstRate != null || anyItem.igstRate != null) {
      throw new Error("GST rates must be inherited from the invoice. Do not send cgstRate/sgstRate.");
    }
  }
}

export function getRemainingBalances(note: {
  taxableAmount: any;
  cgst: any;
  sgst: any;
  igst?: any;
  adjustedTaxableAmount?: any;
  adjustedCgst?: any;
  adjustedSgst?: any;
  adjustedIgst?: any;
}) {
  const remainingTaxable = Number(note.taxableAmount) - Number(note.adjustedTaxableAmount || 0);
  const remainingCgst = Number(note.cgst) - Number(note.adjustedCgst || 0);
  const remainingSgst = Number(note.sgst) - Number(note.adjustedSgst || 0);
  const remainingIgst = Number(note.igst || 0) - Number(note.adjustedIgst || 0);
  return {
    remainingTaxable: Number(remainingTaxable.toFixed(2)),
    remainingCgst: Number(remainingCgst.toFixed(2)),
    remainingSgst: Number(remainingSgst.toFixed(2)),
    remainingIgst: Number(remainingIgst.toFixed(2)),
  };
}

async function ensureCreditNoteWithinInvoice(params: { invoiceId: string; taxableAmount: number; total: number; excludeId?: string }) {
  const invoice = await prisma.invoice.findUnique({ where: { id: params.invoiceId } });
  if (!invoice) throw new Error("Invoice not found");

  const existingSum = await prisma.creditNote.aggregate({
    where: { invoiceId: params.invoiceId, ...(params.excludeId ? { id: { not: params.excludeId } } : {}) },
    _sum: { total: true },
  });
  assertCreditNoteWithinInvoiceTotals({
    invoiceSubtotal: Number(invoice.subtotal),
    invoiceTotal: Number(invoice.total),
    existingCreditNoteTotal: Number(existingSum._sum.total || 0),
    taxableAmount: params.taxableAmount,
    total: params.total,
  });
}

export async function createCreditNote(input: {
  creditNoteNumber: string;
  invoiceId: string;
  creditNoteDate: string;
  reason: string;
  items: CreditNoteItemInput[];
}) {
  assertNoExplicitGstRates(input.items);
  const invoice = await prisma.invoice.findUnique({
    where: { id: input.invoiceId },
    include: { items: true },
  });
  if (!invoice) throw new Error("Invoice not found");

  const computed = deriveCreditNoteTotals({
    invoiceItems: invoice.items.map((item) => ({
      hsnSac: item.hsnSac,
      cgstRate: toNumber(item.cgstRate),
      sgstRate: toNumber(item.sgstRate),
      igstRate: toNumber(item.igstRate),
    })),
    noteItems: input.items,
  });

  await ensureCreditNoteWithinInvoice({
    invoiceId: input.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
  });

  return prisma.creditNote.create({
    data: {
      creditNoteNumber: input.creditNoteNumber,
      invoiceId: input.invoiceId,
      creditNoteDate: new Date(input.creditNoteDate),
      taxableAmount: computed.taxableAmount,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      total: computed.total,
      reason: input.reason,
      status: "DRAFT",
      items: { create: computed.items },
    },
    include: { items: true },
  });
}

export async function updateCreditNoteWithGuard(id: string, data: any) {
  const existing = await prisma.creditNote.findUnique({ where: { id }, include: { items: true } });
  if (!existing) return "NOT_FOUND" as const;
  if (existing.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  const submitted = existing.status === "ISSUED" || existing.status === "ADJUSTED" || Boolean(existing.immutableAt);
  const metadataWhitelist = new Set(["creditNoteDate", "reason"]);
  if (submitted) {
    const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
    if (hasDisallowed) {
      throw new Error("Only non-financial metadata fields can be edited after submission.");
    }
  }
  if (!submitted && existing.status !== "DRAFT") return "IMMUTABLE" as const;

  let computed;
  if (data.items) {
    assertNoExplicitGstRates(data.items);
    const invoice = await prisma.invoice.findUnique({
      where: { id: data.invoiceId ?? existing.invoiceId },
      include: { items: true },
    });
    if (!invoice) throw new Error("Invoice not found");
    computed = deriveCreditNoteTotals({
      invoiceItems: invoice.items.map((item) => ({
        hsnSac: item.hsnSac,
        cgstRate: toNumber(item.cgstRate),
        sgstRate: toNumber(item.sgstRate),
        igstRate: toNumber(item.igstRate),
      })),
      noteItems: data.items,
    });
  } else {
    computed = {
      taxableAmount: Number(existing.taxableAmount),
      cgst: Number(existing.cgst),
      sgst: Number(existing.sgst),
      igst: Number(existing.igst || 0),
      total: Number(existing.total),
      items: existing.items,
    };
  }

  await ensureCreditNoteWithinInvoice({
    invoiceId: data.invoiceId ?? existing.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
    excludeId: existing.id,
  });
  if (computed.taxableAmount < Number(existing.adjustedTaxableAmount || 0)) {
    throw new Error("Adjusted taxable amount exceeds credit note taxable amount");
  }
  if (
    computed.cgst < Number(existing.adjustedCgst || 0) ||
    computed.sgst < Number(existing.adjustedSgst || 0) ||
    computed.igst < Number(existing.adjustedIgst || 0)
  ) {
    throw new Error("Adjusted GST exceeds credit note GST amount");
  }

  const updated = await prisma.creditNote.update({
    where: { id },
    data: {
      invoiceId: data.invoiceId ?? existing.invoiceId,
      creditNoteDate: data.creditNoteDate ? new Date(data.creditNoteDate) : existing.creditNoteDate,
      reason: data.reason ?? existing.reason,
      taxableAmount: computed.taxableAmount,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      total: computed.total,
      items: data.items ? { deleteMany: {}, create: computed.items } : undefined,
    },
    include: { items: true },
  });

  return { before: existing, updated, metadataOnly: submitted } as const;
}

export async function issueCreditNoteWithIrn(
  creditNoteId: string,
  createIrn: (params: {
    creditNote: any;
    invoice: any;
    snapshot: any;
    referenceIrn: string;
  }) => Promise<{ irnNumber: string; signedQr: string; ackNumber: string; ackDate: Date }>
) {
  // FINANCIAL IMMUTABILITY: Do not modify without accounting approval.
  const creditNote = await prisma.creditNote.findUnique({
    where: { id: creditNoteId },
    include: { items: true, invoice: { include: { irnRecord: true, companySnapshot: true } }, irnRecord: true },
  });
  if (!creditNote) throw new Error("Credit note not found");
  if (creditNote.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  if (creditNote.status !== "DRAFT") return creditNote;
  if (creditNote.irnRecord) return creditNote;

  const referenceIrn = creditNote.invoice?.irnRecord?.irnNumber;
  if (!referenceIrn) throw new Error("Reference invoice IRN missing");
  const snapshot = creditNote.invoice?.companySnapshot;
  if (!snapshot) throw new Error("Invoice company snapshot missing");

  const irnResult = await createIrn({
    creditNote,
    invoice: creditNote.invoice,
    snapshot,
    referenceIrn,
  });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.creditNote.update({
      where: { id: creditNote.id },
      data: { status: "ISSUED", immutableAt: new Date(), immutableReason: "ISSUED" },
      include: { items: true, irnRecord: true },
    });

    await tx.iRNRecord.create({
      data: {
        creditNoteId: creditNote.id,
        irnNumber: irnResult.irnNumber,
        ackNumber: irnResult.ackNumber,
        ackDate: irnResult.ackDate,
        signedQr: irnResult.signedQr,
        status: "ACTIVE",
      },
    });

    return updated;
  });
}
