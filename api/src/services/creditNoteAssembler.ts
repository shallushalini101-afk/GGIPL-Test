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
  referenceInvoiceNumber: string;
  referenceInvoiceDate: string;
  referenceInvoiceKind: "INVOICE" | "TRAVEL_INVOICE";
  employeeName: string;
  poNumber: string;
  poDate: string;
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

export async function assembleCreditNotePrint(creditNoteId: string): Promise<CreditNotePrintDTO> {
  const creditNote = await prisma.creditNote.findUnique({
    where: { id: creditNoteId },
    include: {
      items: true,
      irnRecord: true,
      invoice: { include: { companySnapshot: true, account: true, employee: true, travelItems: { select: { id: true }, take: 1 } } },
    },
  });

  if (!creditNote) throw new Error("Credit note not found");
  if (!creditNote.invoice?.companySnapshot) throw new Error("Invoice company snapshot missing");
  if (!creditNote.invoice?.account) throw new Error("Invoice account missing");
  const companySettings = await prisma.companySettings.findFirst();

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
    referenceInvoiceNumber: creditNote.invoice?.invoiceNumber || "-",
    referenceInvoiceDate: creditNote.invoice?.invoiceDate
      ? creditNote.invoice.invoiceDate.toISOString().slice(0, 10)
      : "-",
    referenceInvoiceKind: creditNote.invoice?.travelItems?.length ? "TRAVEL_INVOICE" : "INVOICE",
    employeeName: creditNote.invoice?.employee?.name || "-",
    poNumber: creditNote.poNumber || "-",
    poDate: creditNote.poDate ? creditNote.poDate.toISOString().slice(0, 10) : "-",
    items: creditNote.items.length > 0
      ? creditNote.items.map((item) => ({
        description: item.description,
        quantity: item.quantity,
        rate: Number(item.rate),
        hsnSac: item.hsnSac,
        cgstRate: Number(item.cgstRate),
        sgstRate: Number(item.sgstRate),
        igstRate: Number(item.igstRate || 0),
        amount: Number(item.amount),
      }))
      : (() => {
        const taxable = Number(creditNote.taxableAmount || 0);
        const totalTax = Number(creditNote.cgst || 0) + Number(creditNote.sgst || 0) + Number(creditNote.igst || 0);
        const rate = taxable > 0 ? Number(((totalTax / taxable) * 100).toFixed(2)) : 0;
        const igstRate = Number(creditNote.igst || 0) > 0 ? rate : 0;
        const cgstRate = Number(creditNote.igst || 0) > 0 ? 0 : Number((rate / 2).toFixed(2));
        const sgstRate = Number(creditNote.igst || 0) > 0 ? 0 : Number((rate / 2).toFixed(2));
        return [
          {
            description: "Credit Note Adjustment",
            quantity: 1,
            rate: taxable,
            hsnSac: "-",
            cgstRate,
            sgstRate,
            igstRate,
            amount: taxable,
          },
        ];
      })(),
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
      invoicePhone: creditNote.invoice.companySnapshot.invoicePhone as any,
      invoiceEmail: creditNote.invoice.companySnapshot.invoiceEmail,
      taxCalculationMode: creditNote.invoice.companySnapshot.taxCalculationMode,
      logoUrl: companySettings?.logoUrl || null,
    },
    account: {
      companyName: creditNote.invoice.account.companyName,
      address: creditNote.invoice.account.address || null,
      city: creditNote.invoice.account.city || null,
      state: creditNote.invoice.account.state || null,
      stateCode: creditNote.invoice.account.stateCode || null,
      pincode: creditNote.invoice.account.pincode || null,
      gstNumber: creditNote.invoice.account.gstNumber,
      pan: creditNote.invoice.account.pan,
      email: creditNote.invoice.account.email,
      phoneNumber: creditNote.invoice.account.phoneNumber as any,
    },
    irn: creditNote.irnRecord
      ? {
        irnNumber: creditNote.irnRecord.irnNumber || '',
        signedQr: creditNote.irnRecord.signedQr || '',
        ackNumber: creditNote.irnRecord.ackNumber || undefined,
        ackDate: creditNote.irnRecord.ackDate ? creditNote.irnRecord.ackDate.toISOString().slice(0, 10) : undefined,
      }
      : undefined,
  };
}
