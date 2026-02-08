import { prisma } from "../config/prisma";

export type CreditNotePrintDTO = {
  creditNoteNumber: string;
  creditNoteDate: string;
  taxableAmount: number;
  adjustedTaxableAmount: number;
  remainingTaxableAmount: number;
  cgst: number;
  adjustedCgst: number;
  remainingCgst: number;
  sgst: number;
  adjustedSgst: number;
  remainingSgst: number;
  igst: number;
  adjustedIgst: number;
  remainingIgst: number;
  total: number;
  reason: string;
  invoiceNumber: string;
  invoiceIrn?: string;
  items: Array<{
    description: string;
    quantity: number;
    rate: number;
    hsnSac: string;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
    amount: number;
  }>;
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
    invoicePhone: string;
    invoiceEmail: string;
    taxCalculationMode: "TAX_EXCLUSIVE" | "TAX_INCLUSIVE";
  };
  account: {
    companyName: string;
    address: string;
    city: string;
    state: string;
    stateCode: string;
    pincode: string;
    gstNumber: string;
    pan: string;
    email?: string | null;
    phoneNumber?: string | null;
  };
  irn?: {
    irnNumber: string;
    signedQr: string;
    ackNumber?: string;
    ackDate?: string;
  };
};

export async function assembleCreditNotePrint(creditNoteId: string): Promise<CreditNotePrintDTO> {
  const creditNote = await prisma.creditNote.findUnique({
    where: { id: creditNoteId },
    include: {
      items: true,
      irnRecord: true,
      invoice: { include: { irnRecord: true, companySnapshot: true, account: true } },
    },
  });

  if (!creditNote) throw new Error("Credit note not found");
  if (!creditNote.invoice?.companySnapshot) throw new Error("Invoice company snapshot missing");
  if (!creditNote.invoice?.account) throw new Error("Invoice account missing");

  return {
    creditNoteNumber: creditNote.creditNoteNumber,
    creditNoteDate: creditNote.creditNoteDate.toISOString().slice(0, 10),
    taxableAmount: Number(creditNote.taxableAmount),
    adjustedTaxableAmount: Number(creditNote.adjustedTaxableAmount || 0),
    remainingTaxableAmount: Number(
      (Number(creditNote.taxableAmount) - Number(creditNote.adjustedTaxableAmount || 0)).toFixed(2)
    ),
    cgst: Number(creditNote.cgst),
    adjustedCgst: Number(creditNote.adjustedCgst || 0),
    remainingCgst: Number((Number(creditNote.cgst) - Number(creditNote.adjustedCgst || 0)).toFixed(2)),
    sgst: Number(creditNote.sgst),
    adjustedSgst: Number(creditNote.adjustedSgst || 0),
    remainingSgst: Number((Number(creditNote.sgst) - Number(creditNote.adjustedSgst || 0)).toFixed(2)),
    igst: Number(creditNote.igst || 0),
    adjustedIgst: Number(creditNote.adjustedIgst || 0),
    remainingIgst: Number((Number(creditNote.igst || 0) - Number(creditNote.adjustedIgst || 0)).toFixed(2)),
    total: Number(creditNote.total),
    reason: creditNote.reason,
    invoiceNumber: creditNote.invoice.invoiceNumber,
    invoiceIrn: creditNote.invoice.irnRecord?.irnNumber,
    items: creditNote.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      rate: Number(item.rate),
      hsnSac: item.hsnSac,
      cgstRate: Number(item.cgstRate),
      sgstRate: Number(item.sgstRate),
      igstRate: Number(item.igstRate || 0),
      amount: Number(item.amount),
    })),
    company: {
      companyName: creditNote.invoice.companySnapshot.companyName,
      legalName: creditNote.invoice.companySnapshot.legalName,
      address: creditNote.invoice.companySnapshot.address,
      state: creditNote.invoice.companySnapshot.state,
      country: creditNote.invoice.companySnapshot.country,
      pincode: creditNote.invoice.companySnapshot.pincode,
      pan: creditNote.invoice.companySnapshot.pan,
      gstin: creditNote.invoice.companySnapshot.gstin,
      footerNote: creditNote.invoice.companySnapshot.footerNote,
      gstRange: creditNote.invoice.companySnapshot.gstRange,
      gstDivision: creditNote.invoice.companySnapshot.gstDivision,
      gstCommissionerate: creditNote.invoice.companySnapshot.gstCommissionerate,
      invoiceCity: creditNote.invoice.companySnapshot.invoiceCity,
      invoiceStateCode: creditNote.invoice.companySnapshot.invoiceStateCode,
      invoicePhone: creditNote.invoice.companySnapshot.invoicePhone,
      invoiceEmail: creditNote.invoice.companySnapshot.invoiceEmail,
      taxCalculationMode: creditNote.invoice.companySnapshot.taxCalculationMode,
    },
    account: {
      companyName: creditNote.invoice.account.companyName,
      address: creditNote.invoice.account.address,
      city: creditNote.invoice.account.city,
      state: creditNote.invoice.account.state,
      stateCode: creditNote.invoice.account.stateCode,
      pincode: creditNote.invoice.account.pincode,
      gstNumber: creditNote.invoice.account.gstNumber,
      pan: creditNote.invoice.account.pan,
      email: creditNote.invoice.account.email,
      phoneNumber: creditNote.invoice.account.phoneNumber,
    },
    irn: creditNote.irnRecord
      ? {
          irnNumber: creditNote.irnRecord.irnNumber,
          signedQr: creditNote.irnRecord.signedQr,
          ackNumber: creditNote.irnRecord.ackNumber || undefined,
          ackDate: creditNote.irnRecord.ackDate ? creditNote.irnRecord.ackDate.toISOString().slice(0, 10) : undefined,
        }
      : undefined,
  };
}
