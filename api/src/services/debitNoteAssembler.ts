import { prisma } from "../config/prisma";

export type DebitNotePrintDTO = {
  debitNoteNumber: string;
  debitNoteDate: string;
  taxableAmount: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  referenceInvoiceNumber: string;
  referenceInvoiceDate: string;
  referenceInvoiceKind: "INVOICE" | "TRAVEL_INVOICE";
  employeeName: string;
  referenceInvoiceIrn?: string;
  poNumber: string;
  poDate: string;
  company: {
    companyName: string;
    legalName: string;
    address: string;
    state: string;
    country: string;
    pincode: string;
    pan: string;
    gstin: string;
    footerNote: string;
    gstRange: string;
    gstDivision: string;
    gstCommissionerate: string;
    invoiceCity: string;
    invoiceStateCode: string;
    invoicePhone: string[];
    invoiceEmail: string;
    taxCalculationMode: "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
    logoUrl: string | null;
  };
  account: {
    companyName: string;
    address: string | null;
    city: string | null;
    state: string | null;
    stateCode: string | null;
    pincode: string | null;
    gstNumber: string;
    pan: string;
    email: string | null;
    phoneNumber: string[] | null;
  };
  irn?: {
    irnNumber: string;
    signedQr: string;
    ackNumber?: string;
    ackDate?: string;
  };
};

export async function assembleDebitNotePrint(debitNoteId: string): Promise<DebitNotePrintDTO> {
  const note = await prisma.debitNote.findUnique({
    where: { id: debitNoteId },
    include: {
      irnRecord: true,
      referenceInvoice: { include: { irnRecord: true, companySnapshot: true, account: true, purchaseOrder: true, employee: true, travelItems: { select: { id: true }, take: 1 } } },
    },
  });
  if (!note) throw new Error("Debit note not found");

  const referenceInvoice = note.referenceInvoice;
  if (!referenceInvoice?.companySnapshot) throw new Error("Invoice company snapshot missing");
  if (!referenceInvoice?.account) throw new Error("Invoice account missing");
  const companySettings = await prisma.companySettings.findFirst();

  const total =
    Number(note.taxableAmount || 0) +
    Number(note.cgst || 0) +
    Number(note.sgst || 0) +
    Number(note.igst || 0);

  return {
    debitNoteNumber: note.debitNoteNumber,
    debitNoteDate: note.createdAt.toISOString().slice(0, 10),
    taxableAmount: Number(note.taxableAmount || 0),
    cgst: Number(note.cgst || 0),
    sgst: Number(note.sgst || 0),
    igst: Number(note.igst || 0),
    total: Number(total.toFixed(2)),
    referenceInvoiceNumber: referenceInvoice.invoiceNumber,
    referenceInvoiceDate: referenceInvoice.invoiceDate
      ? referenceInvoice.invoiceDate.toISOString().slice(0, 10)
      : "-",
    referenceInvoiceKind: referenceInvoice.travelItems?.length ? "TRAVEL_INVOICE" : "INVOICE",
    employeeName: referenceInvoice.employee?.name || "-",
    referenceInvoiceIrn: note.referenceInvoiceIrn || referenceInvoice.irnRecord?.irnNumber || undefined,
    poNumber: referenceInvoice.purchaseOrder?.poNumber || "-",
    poDate: referenceInvoice.purchaseOrder?.poDate
      ? referenceInvoice.purchaseOrder.poDate.toISOString().slice(0, 10)
      : "-",
    company: {
      companyName: referenceInvoice.companySnapshot.companyName,
      legalName: referenceInvoice.companySnapshot.legalName,
      address: referenceInvoice.companySnapshot.address,
      state: referenceInvoice.companySnapshot.state,
      country: referenceInvoice.companySnapshot.country,
      pincode: referenceInvoice.companySnapshot.pincode,
      pan: referenceInvoice.companySnapshot.pan,
      gstin: referenceInvoice.companySnapshot.gstin,
      footerNote: referenceInvoice.companySnapshot.footerNote,
      gstRange: referenceInvoice.companySnapshot.gstRange,
      gstDivision: referenceInvoice.companySnapshot.gstDivision,
      gstCommissionerate: referenceInvoice.companySnapshot.gstCommissionerate,
      invoiceCity: referenceInvoice.companySnapshot.invoiceCity,
      invoiceStateCode: referenceInvoice.companySnapshot.invoiceStateCode,
      invoicePhone: referenceInvoice.companySnapshot.invoicePhone as any,
      invoiceEmail: referenceInvoice.companySnapshot.invoiceEmail,
      taxCalculationMode: referenceInvoice.companySnapshot.taxCalculationMode,
      logoUrl: companySettings?.logoUrl || null,
    },
    account: {
      companyName: referenceInvoice.account.companyName,
      address: referenceInvoice.account.address || null,
      city: referenceInvoice.account.city || null,
      state: referenceInvoice.account.state || null,
      stateCode: referenceInvoice.account.stateCode || null,
      pincode: referenceInvoice.account.pincode || null,
      gstNumber: referenceInvoice.account.gstNumber,
      pan: referenceInvoice.account.pan,
      email: referenceInvoice.account.email,
      phoneNumber: referenceInvoice.account.phoneNumber as any,
    },
    irn: note.irnRecord
      ? {
        irnNumber: note.irnRecord.irnNumber,
        signedQr: note.irnRecord.signedQr,
        ackNumber: note.irnRecord.ackNumber || undefined,
        ackDate: note.irnRecord.ackDate ? note.irnRecord.ackDate.toISOString().slice(0, 10) : undefined,
      }
      : undefined,
  };
}
