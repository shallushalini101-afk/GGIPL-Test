import { prisma } from "../config/prisma";

function pad(num: number, size: number) {
  return num.toString().padStart(size, "0");
}

export async function generateInvoiceNumber(date = new Date()) {
  const year = date.getFullYear();
  const prefix = `INV-${year}-`;
  const latest = await prisma.invoice.findFirst({
    where: { invoiceNumber: { startsWith: prefix } },
    orderBy: { invoiceNumber: "desc" },
  });
  const lastSeq = latest ? Number(latest.invoiceNumber.replace(prefix, "")) : 0;
  return `${prefix}${pad(lastSeq + 1, 4)}`;
}

export async function generateTravelNumber(date = new Date()) {
  const year = date.getFullYear();
  const prefix = `TR-${year}-`;
  const latest = await prisma.travelInvoice.findFirst({
    where: { trNumber: { startsWith: prefix } },
    orderBy: { trNumber: "desc" },
  });
  const lastSeq = latest ? Number(latest.trNumber.replace(prefix, "")) : 0;
  return `${prefix}${pad(lastSeq + 1, 4)}`;
}

export async function generateCreditNoteNumber(date = new Date()) {
  const year = date.getFullYear();
  const prefix = `CN-${year}-`;
  const latest = await prisma.creditNote.findFirst({
    where: { creditNoteNumber: { startsWith: prefix } },
    orderBy: { creditNoteNumber: "desc" },
  });
  const lastSeq = latest ? Number(latest.creditNoteNumber.replace(prefix, "")) : 0;
  return `${prefix}${pad(lastSeq + 1, 4)}`;
}

export async function generateDebitNoteNumber(date = new Date()) {
  const year = date.getFullYear();
  const prefix = `DN-${year}-`;
  const latest = await prisma.debitNote.findFirst({
    where: { debitNoteNumber: { startsWith: prefix } },
    orderBy: { debitNoteNumber: "desc" },
  });
  const lastSeq = latest ? Number(latest.debitNoteNumber.replace(prefix, "")) : 0;
  return `${prefix}${pad(lastSeq + 1, 4)}`;
}
