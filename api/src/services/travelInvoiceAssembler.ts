import { prisma } from "../config/prisma";
import { filterTravelItems } from "../utils/travelService";

export type TravelInvoicePrintDTO = {
  trNumber: string;
  invoiceDate: string;
  poDate: string;
  subtotal: number;
  handlingDiscountAmount: number;
  cgst: number;
  sgst: number;
  total: number;
  employeeName: string;
  poNumber: string;
  items: Array<{
    category: string;
    description: string;
    fromDate: string;
    toDate: string;
    mode: string;
    receiptNumber: string;
    amount: number;
  }>;
  company: {
    companyName: string;
    address: string;
    city: string;
    state: string;
    pincode: string;
    gstin: string;
    pan: string;
    gstRange: string;
    gstDivision: string;
    gstCommissionerate: string;
    phone: string[];
    email: string;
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
    phoneNumber: string[] | null;
  };
  poTravelDescription: string;
  poUnitPrice: number;
  poQuantity: number;
  poUnit: string;
  irn?: {
    ackNo: string;
    ackDate: string;
    irnNumber: string;
    signedQr: string;
  };
};

const formatDate = (date: Date) => {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${day}-${month}-${year}`;
};

export async function assembleTravelInvoicePrint(id: string): Promise<TravelInvoicePrintDTO> {
  const invoice = await prisma.travelInvoice.findUnique({
    where: { id },
    include: {
      items: true,
      irnRecord: true,
      employee: true,
      purchaseOrder: { include: { account: true, items: { include: { service: true } } } },
    },
  });
  if (!invoice) throw new Error("Travel invoice not found");

  const company = await prisma.companySettings.findFirst();
  const invoiceSettings = await prisma.invoiceSettings.findFirst();
  const account = invoice.purchaseOrder?.account;

  const poItems = invoice.purchaseOrder?.items || [];
  const poServiceType = (invoice.purchaseOrder as any)?.serviceType;
  const travelItems = filterTravelItems(poItems as any, poServiceType);
  const travelDesc = travelItems.length > 0 && travelItems[0].description
    ? `Travel Service Location : ${travelItems[0].description}`
    : "Travel Service Location";

  return {
    trNumber: invoice.trNumber,
    invoiceDate: formatDate(invoice.invoiceDate),
    subtotal: Number(invoice.subtotal),
    handlingDiscountAmount: Number(invoice.handlingDiscountAmount || 0),
    cgst: Number(invoice.cgst),
    sgst: Number(invoice.sgst),
    total: Number(invoice.total),
    employeeName: invoice.employee?.name || "-",
    poNumber: invoice.purchaseOrder?.poNumber || "-",
    poDate: invoice.purchaseOrder?.poDate ? formatDate(invoice.purchaseOrder.poDate) : "-",
    items: invoice.items.map((item: any) => ({
      category: item.category,
      description: item.description,
      fromDate: formatDate(item.fromDate),
      toDate: formatDate(item.toDate),
      mode: item.mode || "",
      receiptNumber: item.receiptNumber,
      amount: Number(item.amount),
    })),
    company: {
      companyName: company?.companyName || "GG Instruments Pvt Ltd",
      address: company?.address || "No. 41, 1st Main, Industrial Town, Rajajinagar",
      city: invoiceSettings?.invoiceCity || "Bengaluru",
      state: company?.state || "Karnataka",
      pincode: company?.pincode || "560010",
      gstin: company?.gstin || "29AABCG1017F1ZZ",
      pan: company?.pan || "AABCG1017F",
      gstRange: invoiceSettings?.gstRange || "Bengaluru North Range",
      gstDivision: invoiceSettings?.gstDivision || "Bengaluru North Division",
      gstCommissionerate: invoiceSettings?.gstCommissionerate || "Bengaluru North Commissionerate",
      phone: (company?.phone || ["+91-80-2314 7747"]) as string[],
      email: company?.email || "ggipl@ggipl.com",
      logoUrl: company?.logoUrl || null,
    },
    account: {
      companyName: account?.companyName || "ABB India Ltd",
      address: account?.address || null,
      city: account?.city || null,
      state: account?.state || null,
      stateCode: account?.stateCode || null,
      pincode: account?.pincode || null,
      gstNumber: account?.gstNumber || "29AAACA3834B1Z4",
      phoneNumber: (account?.phoneNumber || []) as string[],
    },
    poTravelDescription: travelDesc,
    poUnitPrice: (travelItems as any[]).length > 0 ? Number((travelItems[0] as any).unitPrice) : 0,
    poQuantity: ((): number => {
      const up = (travelItems as any[]).length > 0 ? Number((travelItems[0] as any).unitPrice) : 0;
      if (up <= 0) return 1;
      return Number((Number(invoice.subtotal) / up).toFixed(2));
    })(),
    poUnit: "NOS",
    irn: invoice.irnRecord
      ? {
        ackNo: invoice.irnRecord.ackNumber || "-",
        ackDate: invoice.irnRecord.ackDate ? formatDate(invoice.irnRecord.ackDate) : "-",
        irnNumber: invoice.irnRecord.irnNumber,
        signedQr: invoice.irnRecord.signedQr || invoice.irnRecord.irnNumber,
      }
      : undefined,
  };
}
