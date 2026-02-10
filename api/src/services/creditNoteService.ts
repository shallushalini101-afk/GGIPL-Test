import { prisma } from "../config/prisma";
import { assertCreditNoteWithinInvoiceTotals } from "./gstValidation";

function computeTotals(baseAmount: number, gstType: "CGST_SGST" | "IGST", gstRate: number) {
  const taxableAmount = Number(baseAmount || 0);
  if (gstType === "IGST") {
    const igst = Number(((taxableAmount * gstRate) / 100).toFixed(2));
    const total = Number((taxableAmount + igst).toFixed(2));
    return { taxableAmount, cgst: 0, sgst: 0, igst, total };
  }
  const halfRate = Number(gstRate || 0) / 2;
  const cgst = Number(((taxableAmount * halfRate) / 100).toFixed(2));
  const sgst = Number(((taxableAmount * halfRate) / 100).toFixed(2));
  const total = Number((taxableAmount + cgst + sgst).toFixed(2));
  return { taxableAmount, cgst, sgst, igst: 0, total };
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
  poNumber: string;
  poDate: string;
  creditNoteDate: string;
  reason?: string;
  baseAmount: number;
  gstType: "CGST_SGST" | "IGST";
  gstRate: number;
}) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: input.invoiceId },
    include: { items: true },
  });
  if (!invoice) throw new Error("Invoice not found");
  const creditDate = new Date(input.creditNoteDate);
  if (Number.isNaN(creditDate.getTime())) {
    throw new Error("Invalid credit note date");
  }
  if (invoice.invoiceDate && creditDate < invoice.invoiceDate) {
    throw new Error("Credit note date cannot be earlier than invoice date");
  }

  const computed = computeTotals(Number(input.baseAmount), input.gstType, Number(input.gstRate));

  await ensureCreditNoteWithinInvoice({
    invoiceId: input.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
  });

  return prisma.creditNote.create({
    data: {
      creditNoteNumber: input.creditNoteNumber,
      invoiceId: input.invoiceId,
      poNumber: input.poNumber,
      poDate: new Date(input.poDate),
      creditNoteDate: new Date(input.creditNoteDate),
      taxableAmount: computed.taxableAmount,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      total: computed.total,
      reason: input.reason ?? "",
      status: "DRAFT",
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
  const metadataWhitelist = new Set(["creditNoteDate", "reason", "poNumber", "poDate"]);
  if (submitted) {
    const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
    if (hasDisallowed) {
      throw new Error("Only non-financial metadata fields can be edited after submission.");
    }
  }
  if (!submitted && existing.status !== "DRAFT") return "IMMUTABLE" as const;

  if (data.items) {
    throw new Error("Credit note items are not supported. Use amount-based fields only.");
  }
  let computed = {
    taxableAmount: Number(existing.taxableAmount),
    cgst: Number(existing.cgst),
    sgst: Number(existing.sgst),
    igst: Number(existing.igst || 0),
    total: Number(existing.total),
  };
  if (data.baseAmount != null || data.gstType || data.gstRate != null) {
    const gstType = (data.gstType ?? (Number(existing.igst || 0) > 0 ? "IGST" : "CGST_SGST")) as "CGST_SGST" | "IGST";
    const gstRate = Number(data.gstRate ?? (Number(existing.taxableAmount) > 0
      ? ((Number(existing.cgst || 0) + Number(existing.sgst || 0) + Number(existing.igst || 0)) / Number(existing.taxableAmount)) * 100
      : 0));
    const baseAmount = Number(data.baseAmount ?? existing.taxableAmount);
    computed = computeTotals(baseAmount, gstType, gstRate);
  }

  await ensureCreditNoteWithinInvoice({
    invoiceId: data.invoiceId ?? existing.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
    excludeId: existing.id,
  });
  if (data.creditNoteDate) {
    const invoice = await prisma.invoice.findUnique({ where: { id: data.invoiceId ?? existing.invoiceId } });
    if (invoice?.invoiceDate) {
      const creditDate = new Date(data.creditNoteDate);
      if (Number.isNaN(creditDate.getTime())) {
        throw new Error("Invalid credit note date");
      }
      if (creditDate < invoice.invoiceDate) {
        throw new Error("Credit note date cannot be earlier than invoice date");
      }
    }
  }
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
      poNumber: data.poNumber ?? existing.poNumber,
      poDate: data.poDate ? new Date(data.poDate) : existing.poDate,
      creditNoteDate: data.creditNoteDate ? new Date(data.creditNoteDate) : existing.creditNoteDate,
      reason: data.reason ?? existing.reason,
      taxableAmount: computed.taxableAmount,
      cgst: computed.cgst,
      sgst: computed.sgst,
      igst: computed.igst,
      total: computed.total,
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
