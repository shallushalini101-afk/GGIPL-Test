import { prisma } from "../config/prisma";
import { DebitNoteStatus } from "@prisma/client";
import { env } from "../config/env";
import { deriveDebitNoteTotals } from "./gstValidation";

function toNumber(value: any) {
  return Number(value || 0);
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
}) {
  const invoice = await prisma.invoice.findUnique({
    where: { id: input.referenceInvoiceId },
    include: { irnRecord: true, items: true },
  });
  if (!invoice) throw new Error("Invoice not found");
  if (invoice.status !== "SUBMITTED" && invoice.status !== "IRN_GENERATED") {
    throw new Error("Debit note requires a submitted invoice");
  }
  const now = new Date();
  if (invoice.invoiceDate && now < invoice.invoiceDate) {
    throw new Error("Debit note date cannot be earlier than invoice date");
  }

  const derived = deriveDebitNoteTotals({
    invoiceItems: invoice.items.map((item) => ({
      hsnSac: item.hsnSac,
      cgstRate: toNumber(item.cgstRate),
      sgstRate: toNumber(item.sgstRate),
      igstRate: toNumber(item.igstRate),
    })),
    taxableAmount: input.taxableAmount,
  });

  return prisma.debitNote.create({
    data: {
      debitNoteNumber: input.debitNoteNumber,
      referenceInvoiceId: input.referenceInvoiceId,
      referenceInvoiceIrn: invoice.irnRecord?.irnNumber || "",
      taxableAmount: derived.taxableAmount,
      cgst: derived.cgst,
      sgst: derived.sgst,
      igst: derived.igst,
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

  if (data.cgst != null || data.sgst != null || data.igst != null) {
    throw new Error("GST rates must be inherited from the invoice. Do not send cgst/sgst/igst.");
  }

  let derived = null as null | { taxableAmount: number; cgst: number; sgst: number; igst: number };
  if (data.taxableAmount != null || data.referenceInvoiceId != null) {
    const invoice = await prisma.invoice.findUnique({
      where: { id: data.referenceInvoiceId ?? existing.referenceInvoiceId },
      include: { items: true },
    });
    if (!invoice) throw new Error("Invoice not found");
    derived = deriveDebitNoteTotals({
      invoiceItems: invoice.items.map((item) => ({
        hsnSac: item.hsnSac,
        cgstRate: toNumber(item.cgstRate),
        sgstRate: toNumber(item.sgstRate),
        igstRate: toNumber(item.igstRate),
      })),
      taxableAmount: data.taxableAmount ?? existing.taxableAmount,
    });
  }

  const updated = await prisma.debitNote.update({
    where: { id },
    data: {
      debitNoteNumber: data.debitNoteNumber ?? existing.debitNoteNumber,
      referenceInvoiceId: data.referenceInvoiceId ?? existing.referenceInvoiceId,
      referenceInvoiceIrn: data.referenceInvoiceIrn ?? existing.referenceInvoiceIrn,
      taxableAmount: derived ? derived.taxableAmount : existing.taxableAmount,
      cgst: derived ? derived.cgst : existing.cgst,
      sgst: derived ? derived.sgst : existing.sgst,
      igst: derived ? derived.igst : existing.igst,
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
