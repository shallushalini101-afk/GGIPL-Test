import { prisma } from "../config/prisma";

const formatDateDDMMYYYY = (date: Date) => {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

export type InvoicePrintDTO = {
  invoiceNumber: string;
  invoiceDate: string;
  subtotal: number;
  cgst: number;
  sgst: number;
  igst: number;
  total: number;
  employeeName: string;
  poNumber: string;
  poDate: string;
  serviceType?: string;
  travelItems?: Array<{
    category: string;
    description: string;
    fromDate: string;
    toDate: string;
    mode: string;
    receiptNo: string;
    amount: number;
  }>;
  items: Array<{
    description: string;
    quantity: number;
    unit: string;
    rate: number;
    hsnSac: string;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
    amount: number;
    taxableAmount: number;
    cgstAmount: number;
    sgstAmount: number;
    igstAmount: number;
    totalAmount: number;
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
    logoUrl?: string | null;
  };
  account: {
    companyName: string;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    stateCode?: string | null;
    pincode?: string | null;
    gstNumber: string;
    pan: string;
    email?: string | null;
    phoneNumber?: string[] | null;
  };
  irn?: {
    irnNumber: string;
    signedQr: string;
    ackNumber?: string;
    ackDate?: string;
  };
};

export async function assembleInvoicePrint(invoiceId: string): Promise<InvoicePrintDTO> {
  const invoice = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: {
      items: true,
      travelItems: true,
      employee: true,
      purchaseOrder: true,
      irnRecord: true,
      companySnapshot: true,
      account: true,
    },
  });

  if (!invoice) throw new Error("Invoice not found");
  if (!invoice.companySnapshot) throw new Error("Invoice company snapshot missing");
  const companySettings = await prisma.companySettings.findFirst();

  return {
    invoiceNumber: invoice.invoiceNumber,
    invoiceDate: formatDateDDMMYYYY(invoice.invoiceDate),
    subtotal: Number(invoice.subtotal),
    cgst: Number(invoice.cgst),
    sgst: Number(invoice.sgst),
    igst: Number(invoice.igst),
    total: Number(invoice.total),
    employeeName: invoice.employee.name,
    poNumber: invoice.customPoNumber || invoice.purchaseOrder.poNumber,
    poDate: formatDateDDMMYYYY(invoice.purchaseOrder.poDate),
    serviceType: invoice.purchaseOrder.serviceType,
    travelItems: (invoice.travelItems || []).map((item) => ({
      category: item.category,
      description: item.description,
      fromDate: formatDateDDMMYYYY(item.fromDate),
      toDate: formatDateDDMMYYYY(item.toDate),
      mode: item.mode,
      receiptNo: item.receiptNo,
      amount: Number(item.amount || 0),
    })),
    items: invoice.items.map((item) => ({
      description: item.description,
      quantity: Number(item.quantity),
      unit: item.unit || "NOS",
      rate: Number(item.rate),
      hsnSac: item.hsnSac,
      cgstRate: Number(item.cgstRate),
      sgstRate: Number(item.sgstRate),
      igstRate: Number(item.igstRate),
      amount: Number(item.amount),
      taxableAmount: Number(item.taxableAmount || item.amount),
      cgstAmount: Number(item.cgstAmount || 0),
      sgstAmount: Number(item.sgstAmount || 0),
      igstAmount: Number(item.igstAmount || 0),
      totalAmount: Number(item.totalAmount || 0),
    })),
    company: {
      companyName: invoice.companySnapshot.companyName,
      legalName: invoice.companySnapshot.legalName,
      address: invoice.companySnapshot.address,
      state: invoice.companySnapshot.state,
      country: invoice.companySnapshot.country,
      pincode: invoice.companySnapshot.pincode,
      pan: invoice.companySnapshot.pan,
      gstin: invoice.companySnapshot.gstin,
      footerNote: invoice.companySnapshot.footerNote,
      gstRange: invoice.companySnapshot.gstRange,
      gstDivision: invoice.companySnapshot.gstDivision,
      gstCommissionerate: invoice.companySnapshot.gstCommissionerate,
      invoiceCity: invoice.companySnapshot.invoiceCity,
      invoiceStateCode: invoice.companySnapshot.invoiceStateCode,
      invoicePhone: invoice.companySnapshot.invoicePhone as any,
      invoiceEmail: invoice.companySnapshot.invoiceEmail,
      taxCalculationMode: invoice.companySnapshot.taxCalculationMode,
      logoUrl: companySettings?.logoUrl || null,
    },
    account: {
      companyName: invoice.account.companyName,
      address: invoice.account.address || null,
      city: invoice.account.city || null,
      state: invoice.account.state || null,
      stateCode: invoice.account.stateCode || null,
      pincode: invoice.account.pincode || null,
      gstNumber: invoice.account.gstNumber,
      pan: invoice.account.pan,
      email: invoice.account.email,
      phoneNumber: invoice.account.phoneNumber as any,
    },
    irn: invoice.irnRecord
      ? {
        irnNumber: invoice.irnRecord.irnNumber || '',
        signedQr: invoice.irnRecord.signedQr || '',
        ackNumber: invoice.irnRecord.ackNumber || undefined,
        ackDate: invoice.irnRecord.ackDate ? formatDateDDMMYYYY(invoice.irnRecord.ackDate) : undefined,
      }
      : undefined,
  };
}
