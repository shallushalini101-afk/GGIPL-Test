import { prisma } from "../config/prisma";
import { TaxCalculationMode } from "@prisma/client";

type CreditNoteItemInput = {
  description: string;
  quantity: number;
  rate: number;
  hsnSac: string;
  cgstRate?: number;
  sgstRate?: number;
  amount?: number;
};

function calcExclusive(gross: number, totalRate: number) {
  const taxable = gross;
  const tax = (taxable * totalRate) / 100;
  return { taxable, tax };
}

function calcInclusive(gross: number, totalRate: number) {
  const taxable = totalRate === 0 ? gross : gross / (1 + totalRate / 100);
  const tax = gross - taxable;
  return { taxable, tax };
}

function toNumber(value: any) {
  return Number(value || 0);
}

function rateMatch(a: number, b: number) {
  return Math.abs(Number(a.toFixed(4)) - Number(b.toFixed(4))) < 0.0001;
}

function computeTotals(
  items: CreditNoteItemInput[],
  mode: TaxCalculationMode,
  defaults: { cgst: number; sgst: number }
) {
  let taxableAmount = 0;
  let cgst = 0;
  let sgst = 0;

  const computedItems = items.map((item) => {
    const qty = Number(item.quantity);
    const rate = Number(item.rate);
    const gross = qty * rate;

    const cgstRate = item.cgstRate == null || item.cgstRate === 0 ? defaults.cgst : item.cgstRate;
    const sgstRate = item.sgstRate == null || item.sgstRate === 0 ? defaults.sgst : item.sgstRate;
    const totalRate = cgstRate + sgstRate;

    const calc = mode === "TAX_INCLUSIVE" ? calcInclusive(gross, totalRate) : calcExclusive(gross, totalRate);

    const itemCgst = (calc.tax * cgstRate) / (totalRate || 1);
    const itemSgst = (calc.tax * sgstRate) / (totalRate || 1);

    taxableAmount += calc.taxable;
    cgst += itemCgst;
    sgst += itemSgst;

    return {
      description: item.description,
      quantity: qty,
      rate,
      hsnSac: item.hsnSac,
      cgstRate,
      sgstRate,
      amount: Number(calc.taxable.toFixed(2)),
    };
  });

  const total = taxableAmount + cgst + sgst;

  return {
    taxableAmount: Number(taxableAmount.toFixed(2)),
    cgst: Number(cgst.toFixed(2)),
    sgst: Number(sgst.toFixed(2)),
    total: Number(total.toFixed(2)),
    items: computedItems,
  };
}

export function getRemainingBalances(note: { taxableAmount: any; cgst: any; sgst: any; adjustedTaxableAmount?: any; adjustedCgst?: any; adjustedSgst?: any }) {
  const remainingTaxable = Number(note.taxableAmount) - Number(note.adjustedTaxableAmount || 0);
  const remainingCgst = Number(note.cgst) - Number(note.adjustedCgst || 0);
  const remainingSgst = Number(note.sgst) - Number(note.adjustedSgst || 0);
  return {
    remainingTaxable: Number(remainingTaxable.toFixed(2)),
    remainingCgst: Number(remainingCgst.toFixed(2)),
    remainingSgst: Number(remainingSgst.toFixed(2)),
  };
}

async function ensureCreditNoteWithinInvoice(params: { invoiceId: string; taxableAmount: number; total: number; excludeId?: string }) {
  const invoice = await prisma.invoice.findUnique({ where: { id: params.invoiceId } });
  if (!invoice) throw new Error("Invoice not found");

  if (params.taxableAmount > Number(invoice.subtotal)) {
    throw new Error("Credit note taxable amount exceeds invoice taxable amount");
  }

  const existingSum = await prisma.creditNote.aggregate({
    where: { invoiceId: params.invoiceId, ...(params.excludeId ? { id: { not: params.excludeId } } : {}) },
    _sum: { total: true },
  });
  const totalWithNew = Number(existingSum._sum.total || 0) + params.total;
  if (totalWithNew > Number(invoice.total)) {
    throw new Error("Sum of credit notes exceeds invoice total");
  }
}

async function ensureCreditNoteRatesMatchInvoice(params: { invoiceId: string; taxableAmount: number; cgst: number; sgst: number }) {
  const invoice = await prisma.invoice.findUnique({ where: { id: params.invoiceId } });
  if (!invoice) throw new Error("Invoice not found");

  const invoiceTaxable = toNumber(invoice.subtotal);
  const invoiceCgstRate = invoiceTaxable > 0 ? toNumber(invoice.cgst) / invoiceTaxable : 0;
  const invoiceSgstRate = invoiceTaxable > 0 ? toNumber(invoice.sgst) / invoiceTaxable : 0;
  const invoiceUsesIgst = toNumber(invoice.igst) > 0;

  const noteTaxable = toNumber(params.taxableAmount);
  const noteCgstRate = noteTaxable > 0 ? toNumber(params.cgst) / noteTaxable : 0;
  const noteSgstRate = noteTaxable > 0 ? toNumber(params.sgst) / noteTaxable : 0;

  if (invoiceUsesIgst) {
    throw new Error("Credit Note GST rates do not match Invoice GST rates. Adjustment not allowed.");
  }

  if (!rateMatch(invoiceCgstRate, noteCgstRate) || !rateMatch(invoiceSgstRate, noteSgstRate)) {
    throw new Error("Credit Note GST rates do not match Invoice GST rates. Adjustment not allowed.");
  }
}

export async function createCreditNote(input: {
  creditNoteNumber: string;
  invoiceId: string;
  creditNoteDate: string;
  reason: string;
  items: CreditNoteItemInput[];
}) {
  const settings = await prisma.invoiceSettings.findFirst();
  if (!settings) throw new Error("Invoice settings missing");

  const computed = computeTotals(input.items, settings.taxCalculationMode, {
    cgst: toNumber(settings.defaultCgstRate),
    sgst: toNumber(settings.defaultSgstRate),
  });

  await ensureCreditNoteWithinInvoice({
    invoiceId: input.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
  });
  await ensureCreditNoteRatesMatchInvoice({
    invoiceId: input.invoiceId,
    taxableAmount: computed.taxableAmount,
    cgst: computed.cgst,
    sgst: computed.sgst,
  });

  return prisma.creditNote.create({
    data: {
      creditNoteNumber: input.creditNoteNumber,
      invoiceId: input.invoiceId,
      creditNoteDate: new Date(input.creditNoteDate),
      taxableAmount: computed.taxableAmount,
      cgst: computed.cgst,
      sgst: computed.sgst,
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

  const settings = await prisma.invoiceSettings.findFirst();
  if (!settings) throw new Error("Invoice settings missing");

  const computed = data.items
    ? computeTotals(data.items, settings.taxCalculationMode, {
        cgst: toNumber(settings.defaultCgstRate),
        sgst: toNumber(settings.defaultSgstRate),
      })
    : {
        taxableAmount: Number(existing.taxableAmount),
        cgst: Number(existing.cgst),
        sgst: Number(existing.sgst),
        total: Number(existing.total),
        items: existing.items,
      };

  await ensureCreditNoteWithinInvoice({
    invoiceId: data.invoiceId ?? existing.invoiceId,
    taxableAmount: computed.taxableAmount,
    total: computed.total,
    excludeId: existing.id,
  });
  await ensureCreditNoteRatesMatchInvoice({
    invoiceId: data.invoiceId ?? existing.invoiceId,
    taxableAmount: computed.taxableAmount,
    cgst: computed.cgst,
    sgst: computed.sgst,
  });
  if (computed.taxableAmount < Number(existing.adjustedTaxableAmount || 0)) {
    throw new Error("Adjusted taxable amount exceeds credit note taxable amount");
  }
  if (computed.cgst < Number(existing.adjustedCgst || 0) || computed.sgst < Number(existing.adjustedSgst || 0)) {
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
