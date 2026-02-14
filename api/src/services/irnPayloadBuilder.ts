import { CreditNoteIrnPayloadDTO, DebitNoteIrnPayloadDTO, IrnItemDTO, IrnPartyDTO, IrnPayloadDTO, IrnTaxSummaryDTO, TravelInvoiceIrnPayloadDTO } from "./documentIrnService";

function requireField(value: string | undefined, label: string) {
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing mandatory GST field: ${label}`);
  }
}

export function buildIrnPayload(
  snapshot: {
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
  },
  invoice: {
    invoiceNumber: string;
    invoiceDate: Date;
    subtotal: any;
    total: any;
    cgst: any;
    sgst: any;
    igst: any;
    items: Array<{
      description: string;
      hsnSac: string;
      quantity: number;
      rate: any;
      cgstRate: any;
      sgstRate: any;
      igstRate: any;
      amount: any;
    }>;
    employee?: { name: string; address?: string; contact: string };
  }
): IrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(snapshot.gstRange, "GST Range");
  requireField(snapshot.gstDivision, "GST Division");
  requireField(snapshot.gstCommissionerate, "GST Commissionerate");

  const buyerName = invoice.employee?.name || "Internal";
  const buyerAddress = invoice.employee?.address || "";

  const items = invoice.items.map((item) => ({
    description: item.description,
    hsnSac: item.hsnSac,
    quantity: item.quantity,
    rate: Number(item.rate),
    cgstRate: Number(item.cgstRate),
    sgstRate: Number(item.sgstRate),
    igstRate: Number(item.igstRate),
    amount: Number(item.amount),
  }));

  const taxSummary = {
    taxableValue: Number(invoice.subtotal),
    cgst: Number(invoice.cgst),
    sgst: Number(invoice.sgst),
    igst: Number(invoice.igst),
    totalTax: Number(invoice.cgst) + Number(invoice.sgst) + Number(invoice.igst),
  };

  return {
    seller: {
      name: snapshot.companyName,
      address: snapshot.address,
      state: snapshot.state,
      country: snapshot.country,
      pincode: snapshot.pincode,
      pan: snapshot.pan,
      gstin: snapshot.gstin,
    },
    buyer: {
      name: buyerName,
      address: buyerAddress,
      state: snapshot.state,
      country: snapshot.country,
      pincode: snapshot.pincode,
    },
    invoice: {
      number: invoice.invoiceNumber,
      date: invoice.invoiceDate.toISOString().slice(0, 10),
      subtotal: Number(invoice.subtotal),
      total: Number(invoice.total),
    },
    items,
    taxSummary,
    totalInvoiceValue: Number(invoice.total),
    sellerGstin: snapshot.gstin,
    sellerStateCode: snapshot.invoiceStateCode,
    sellerCity: snapshot.invoiceCity,
    gstRange: snapshot.gstRange,
    gstDivision: snapshot.gstDivision,
    gstCommissionerate: snapshot.gstCommissionerate,
  };
}

export function buildCreditNoteIrnPayload(
  snapshot: {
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
  },
  creditNote: {
    creditNoteNumber: string;
    creditNoteDate: Date;
    taxableAmount: any;
    total: any;
    cgst: any;
    sgst: any;
    igst?: any;
    items: Array<{
      description: string;
      hsnSac: string;
      quantity: number;
      rate: any;
      cgstRate: any;
      sgstRate: any;
      igstRate?: any;
      amount: any;
    }>;
  },
  invoice: { employee?: { name: string; address?: string; contact: string } },
  referenceInvoiceIrn: string
): CreditNoteIrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(snapshot.gstRange, "GST Range");
  requireField(snapshot.gstDivision, "GST Division");
  requireField(snapshot.gstCommissionerate, "GST Commissionerate");

  const buyerName = invoice.employee?.name || "Internal";
  const buyerAddress = invoice.employee?.address || "";

  const items = creditNote.items.map((item) => ({
    description: item.description,
    hsnSac: item.hsnSac,
    quantity: item.quantity,
    rate: Number(item.rate),
    cgstRate: Number(item.cgstRate),
    sgstRate: Number(item.sgstRate),
    igstRate: Number((item as any).igstRate || 0),
    amount: Number(item.amount),
  }));

  const taxSummary = {
    taxableValue: Number(creditNote.taxableAmount),
    cgst: Number(creditNote.cgst),
    sgst: Number(creditNote.sgst),
    igst: Number((creditNote as any).igst || 0),
    totalTax: Number(creditNote.cgst) + Number(creditNote.sgst) + Number((creditNote as any).igst || 0),
  };

  return {
    seller: {
      name: snapshot.companyName,
      address: snapshot.address,
      state: snapshot.state,
      country: snapshot.country,
      pincode: snapshot.pincode,
      pan: snapshot.pan,
      gstin: snapshot.gstin,
    },
    buyer: {
      name: buyerName,
      address: buyerAddress,
      state: snapshot.state,
      country: snapshot.country,
      pincode: snapshot.pincode,
    },
    creditNote: {
      number: creditNote.creditNoteNumber,
      date: creditNote.creditNoteDate.toISOString().slice(0, 10),
      taxableAmount: Number(creditNote.taxableAmount),
      total: Number(creditNote.total),
    },
    referenceInvoiceIrn,
    items,
    taxSummary,
    totalCreditNoteValue: Number(creditNote.total),
    sellerGstin: snapshot.gstin,
    sellerStateCode: snapshot.invoiceStateCode,
    sellerCity: snapshot.invoiceCity,
    gstRange: snapshot.gstRange,
    gstDivision: snapshot.gstDivision,
    gstCommissionerate: snapshot.gstCommissionerate,
  };
}

export function buildDebitNoteIrnPayload(params: {
  debitNote: {
    debitNoteNumber: string;
    createdAt: Date;
    taxableAmount: any;
    cgst: any;
    sgst: any;
    igst: any;
  };
  referenceInvoiceIrn: string;
}): DebitNoteIrnPayloadDTO {
  return {
    debitNote: {
      number: params.debitNote.debitNoteNumber,
      date: params.debitNote.createdAt.toISOString().slice(0, 10),
      taxableAmount: Number(params.debitNote.taxableAmount || 0),
      total:
        Number(params.debitNote.taxableAmount || 0) +
        Number(params.debitNote.cgst || 0) +
        Number(params.debitNote.sgst || 0) +
        Number(params.debitNote.igst || 0),
    },
    referenceInvoiceIrn: params.referenceInvoiceIrn,
  };
}

export function buildTravelInvoiceIrnPayload(params: {
  travelInvoice: {
    trNumber: string;
    invoiceDate: Date;
    subtotal: any;
    total: any;
  };
}): TravelInvoiceIrnPayloadDTO {
  return {
    travelInvoice: {
      number: params.travelInvoice.trNumber,
      date: params.travelInvoice.invoiceDate.toISOString().slice(0, 10),
      taxableAmount: Number(params.travelInvoice.subtotal || 0),
      total: Number(params.travelInvoice.total || 0),
    },
  };
}
