import { prisma } from "../config/prisma";
import { DebitNoteStatus } from "@prisma/client";
import { env } from "../config/env";

function toNumber(value: any) {
  return Number(value || 0);
}

function rateMatch(a: number, b: number) {
  return Math.abs(Number(a.toFixed(4)) - Number(b.toFixed(4))) < 0.0001;
}

function getFinancialYearBounds(date: Date) {
  const year = date.getMonth() >= 3 ? date.getFullYear() : date.getFullYear() - 1;
  const start = new Date(Date.UTC(year, 3, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year + 1, 3, 1, 0, 0, 0));
  return { start, end };
}

export async function createDebitNote(input: {
  debitNoteNumber: string;
  referenceInvoiceId: string;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
}) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: input.referenceInvoiceId },
    include: { irnRecord: true },
  });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== "SUBMITTED" && invoice.status !== "IRN_GENERATED") {
    throw new Error("Debit note requires a submitted invoice");
  }

  const taxableAmount = toNumber(input.taxableAmount);
  const cgst = toNumber(input.cgst);
  const sgst = toNumber(input.sgst);
  const igst = toNumber(input.igst);

  const invoiceTaxable = toNumber(invoice.subtotal);
  const invoiceCgstRate = invoiceTaxable > 0 ? toNumber(invoice.cgst) / invoiceTaxable : 0;
  const invoiceSgstRate = invoiceTaxable > 0 ? toNumber(invoice.sgst) / invoiceTaxable : 0;
  const invoiceIgstRate = invoiceTaxable > 0 ? toNumber(invoice.igst) / invoiceTaxable : 0;
  const invoiceUsesIgst = toNumber(invoice.igst) > 0;

  const debitCgstRate = taxableAmount > 0 ? cgst / taxableAmount : 0;
  const debitSgstRate = taxableAmount > 0 ? sgst / taxableAmount : 0;
  const debitIgstRate = taxableAmount > 0 ? igst / taxableAmount : 0;

  if (invoiceUsesIgst) {
    if (!rateMatch(invoiceIgstRate, debitIgstRate) || cgst > 0 || sgst > 0) {
      throw new Error("Debit Note GST rates do not match Invoice GST rates. Adjustment not allowed.");
    }
  } else {
    if (!rateMatch(invoiceCgstRate, debitCgstRate) || !rateMatch(invoiceSgstRate, debitSgstRate) || igst > 0) {
      throw new Error("Debit Note GST rates do not match Invoice GST rates. Adjustment not allowed.");
    }
  }

  return prisma.debitNote.create({
    data: {
      debitNoteNumber: input.debitNoteNumber,
      referenceInvoiceId: input.referenceInvoiceId,
      referenceInvoiceIrn: invoice.irnRecord?.irnNumber || "",
      taxableAmount,
      cgst,
      sgst,
      igst,
      status: "DRAFT",
    },
  });
}

export async function updateDebitNoteWithGuard(id: string, data: any) {
  const existing = await prisma.debitNote.findUnique({ where: { id } });
  if (!existing) return "NOT_FOUND" as const;
  if (existing.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }

  const submitted = existing.status === "ISSUED" || existing.status === "CANCELLED" || Boolean(existing.immutableAt);
  const metadataWhitelist = new Set(["debitNoteNumber"]);
  if (submitted) {
    const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
    if (hasDisallowed) {
      throw new Error("Only non-financial metadata fields can be edited after submission.");
    }
  }

  const updated = await prisma.debitNote.update({
    where: { id },
    data: {
      debitNoteNumber: data.debitNoteNumber ?? existing.debitNoteNumber,
      referenceInvoiceId: data.referenceInvoiceId ?? existing.referenceInvoiceId,
      referenceInvoiceIrn: data.referenceInvoiceIrn ?? existing.referenceInvoiceIrn,
      taxableAmount: data.taxableAmount ?? existing.taxableAmount,
      cgst: data.cgst ?? existing.cgst,
      sgst: data.sgst ?? existing.sgst,
      igst: data.igst ?? existing.igst,
    },
  });

  return { before: existing, updated, metadataOnly: submitted } as const;
}

export async function issueDebitNoteWithIrn(
  debitNoteId: string,
  createIrn: (params: { debitNote: any; referenceInvoiceIrn: string }) => Promise<{ irnNumber: string; signedQr: string; ackNumber: string; ackDate: Date }>
) {
  const debitNote = await prisma.debitNote.findUnique({
    where: { id: debitNoteId },
    include: { referenceInvoice: { include: { irnRecord: true } } },
  });
  if (!debitNote) throw new Error("Debit note not found");
  if (debitNote.status === "CANCELLED") {
    throw new Error("This document has been cancelled and is legally immutable.");
  }
  if (debitNote.status !== "DRAFT") return debitNote;

  const invoice = debitNote.referenceInvoice;
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== "SUBMITTED" && invoice.status !== "IRN_GENERATED") {
    throw new Error("Debit note requires a submitted invoice");
  }

  const referenceIrn = debitNote.referenceInvoiceIrn || invoice.irnRecord?.irnNumber;
  if (!referenceIrn) throw new Error("Reference invoice IRN missing");

  const { start, end } = getFinancialYearBounds(new Date());
  const yearlyLimit = env.DEBIT_NOTE_YEARLY_LIMIT;
  const issuedCount = await prisma.debitNote.count({
    where: {
      status: "ISSUED",
      immutableAt: { gte: start, lt: end },
    },
  });
  if (issuedCount >= yearlyLimit) {
    throw new Error(`Debit note limit exceeded for the financial year (limit ${yearlyLimit})`);
  }

  const irnResult = await createIrn({ debitNote, referenceInvoiceIrn: referenceIrn });

  return prisma.$transaction(async (tx) => {
    const updated = await tx.debitNote.update({
      where: { id: debitNote.id },
      data: {
        status: "ISSUED",
        irn: irnResult.irnNumber,
        ackNo: irnResult.ackNumber,
        ackDate: irnResult.ackDate,
        signedQr: irnResult.signedQr,
        referenceInvoiceIrn: referenceIrn,
        immutableAt: new Date(),
        immutableReason: "ISSUED",
      },
    });

    return updated;
  });
}
