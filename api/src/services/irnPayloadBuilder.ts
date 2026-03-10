import { IrnPayloadDTO, TravelInvoiceIrnPayloadDTO, CreditNoteIrnPayloadDTO, DebitNoteIrnPayloadDTO } from "./documentIrnService";
import { round2 } from "../utils/math";

type IrnPayloadItem = {
  SlNo: string;
  PrdDesc: string;
  IsServc: string;
  HsnCd: string;
  Qty: number;
  Unit: string;
  UnitPrice: number;
  TotAmt: number;
  Discount: number;
  AssAmt: number;
  GstRt: number;
  CgstAmt: number;
  SgstAmt: number;
  IgstAmt: number;
  CesAmt: number;
  StateCesAmt: number;
  OthChrg: number;
  TotItemVal: number;
};

function requireField(value: string | undefined | null, label: string) {
  if (!value || String(value).trim().length === 0) {
    throw new Error(`Missing mandatory GST field: ${label}`);
  }
}

function formatDate(date: Date): string {
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/**
 * Sanitizes strings for GST APIs by:
 * 1. Replacing common non-ASCII characters (dashes, quotes) with ASCII equivalents.
 * 2. Removing any other remaining non-ASCII characters to prevent '?' in API response.
 */
function sanitizeForGst(str: string | null | undefined): string {
  if (!str) return "";
  return String(str)
    .replace(/[^\x20-\x7E]/g, " ") // Replace non-ASCII with space
    .replace(/\s+/g, " ")          // Collapse multiple spaces
    .trim();
}

function resolveItemDiscount(item: any, totalAmount: number): number {
  const discountType = String(item.discountType || "").toUpperCase();
  const discountValue = toNumber(item.discountValue, 0);

  let discount = 0;
  if (discountType === "PERCENT") {
    discount = (totalAmount * discountValue) / 100;
  } else if (discountType === "AMOUNT") {
    discount = discountValue;
  }

  return round2(clamp(discount, 0, totalAmount));
}

export function buildIrnPayload(
  snapshot: any,
  invoice: any
): IrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(invoice.account?.gstNumber, "Buyer GSTIN");
  requireField(invoice.account?.stateCode, "Buyer State Code");

  const itemList: IrnPayloadItem[] = invoice.items.map((item: any, index: number) => {
    const qty = toNumber(item.quantity, 1) || 1;
    const unitPrice = toNumber(item.rate, 0);
    const totAmt = round2(qty * unitPrice);
    const discount = resolveItemDiscount(item, totAmt);
    const assAmt = round2(totAmt - discount);

    const cgstRate = toNumber(item.cgstRate, 0);
    const sgstRate = toNumber(item.sgstRate, 0);
    const igstRate = toNumber(item.igstRate, 0);
    const gstRate = round2(cgstRate + sgstRate + igstRate);

    const cgstAmt = round2((assAmt * cgstRate) / 100);
    const sgstAmt = round2((assAmt * sgstRate) / 100);
    const igstAmt = round2((assAmt * igstRate) / 100);
    const totItemVal = round2(assAmt + cgstAmt + sgstAmt + igstAmt);

    return {
      SlNo: String(index + 1),
      PrdDesc: sanitizeForGst(item.description),
      IsServc: "Y", // Our items are service items
      HsnCd: item.hsnSac,
      Qty: qty,
      Unit: "NOS", // Fixed unit across invoice flows
      UnitPrice: unitPrice,
      TotAmt: totAmt,
      Discount: discount,
      AssAmt: assAmt,
      GstRt: gstRate,
      CgstAmt: cgstAmt,
      SgstAmt: sgstAmt,
      IgstAmt: igstAmt,
      CesAmt: 0,
      StateCesAmt: 0,
      OthChrg: 0,
      TotItemVal: totItemVal,
    };
  });

  const assVal = round2(itemList.reduce((sum: number, item: IrnPayloadItem) => sum + item.AssAmt, 0));
  const cgstVal = round2(itemList.reduce((sum: number, item: IrnPayloadItem) => sum + item.CgstAmt, 0));
  const sgstVal = round2(itemList.reduce((sum: number, item: IrnPayloadItem) => sum + item.SgstAmt, 0));
  const igstVal = round2(itemList.reduce((sum: number, item: IrnPayloadItem) => sum + item.IgstAmt, 0));
  const itemTotal = round2(itemList.reduce((sum: number, item: IrnPayloadItem) => sum + item.TotItemVal, 0));
  const othChrg = 0;
  const invoiceDiscount = 0;
  const preciseTotal = round2(itemTotal - invoiceDiscount + othChrg);
  const roundedTotal = Math.round(preciseTotal);
  const rndOffAmt = round2(roundedTotal - preciseTotal);
  const totInvVal = roundedTotal;

  return {
    Version: "1.1",
    TranDtls: {
      TaxSch: "GST",
      SupTyp: "B2B",
      RegRev: "N",
      EcmGstin: null,
      IgstOnIntra: "N",
    },
    DocDtls: {
      Typ: "INV",
      No: invoice.invoiceNumber,
      Dt: formatDate(invoice.invoiceDate),
    },
    SellerDtls: {
      Gstin: snapshot.gstin,
      LglNm: sanitizeForGst(snapshot.legalName),
      TrdNm: sanitizeForGst(snapshot.companyName),
      Addr1: sanitizeForGst(snapshot.address),
      Addr2: null,
      Loc: sanitizeForGst(snapshot.invoiceCity),
      Pin: Number(snapshot.pincode),
      Stcd: snapshot.invoiceStateCode,
      Ph: snapshot.invoicePhone?.[0] || null,
      Em: snapshot.invoiceEmail || null,
    },
    BuyerDtls: {
      Gstin: invoice.account.gstNumber,
      LglNm: sanitizeForGst(invoice.account.companyName),
      TrdNm: null,
      Pos: invoice.account.stateCode || snapshot.invoiceStateCode, // Default to seller's state if POS missing
      Addr1: sanitizeForGst(invoice.account.address) || "N/A",
      Addr2: null,
      Loc: sanitizeForGst(invoice.account.city) || "N/A",
      Pin: Number(invoice.account.pincode) || 999999, // Fallback pin
      Stcd: invoice.account.stateCode || "00",
      Ph: null,
      Em: invoice.account.email || null,
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: assVal,
      CgstVal: cgstVal,
      SgstVal: sgstVal,
      IgstVal: igstVal,
      CesVal: 0,
      StCesVal: 0,
      Discount: invoiceDiscount,
      OthChrg: othChrg,
      RndOffAmt: rndOffAmt,
      TotInvVal: totInvVal,
    }
  };
}

export function buildCreditNoteIrnPayload(
  snapshot: any,
  creditNote: any,
  invoice: any,
  referenceInvoiceIrn: string
): CreditNoteIrnPayloadDTO {
  // TODO: Implement full Credit Note payload if needed, 
  // for now returning a compatible structure or throwing if not supported.
  // TaxPro Credit Note payload is usually structured like Invoice but with Typ: "CRN"
  const payload = buildIrnPayload(snapshot, {
    ...creditNote,
    invoiceNumber: creditNote.creditNoteNumber,
    invoiceDate: creditNote.creditNoteDate,
    account: invoice.account,
    items: creditNote.items.map((item: any) => ({
      ...item,
      taxableAmount: item.amount,
      totalAmount: Number(item.amount) + Number(item.cgstAmount || 0) + Number(item.sgstAmount || 0) + Number(item.igstAmount || 0)
    }))
  }) as any;

  payload.DocDtls.Typ = "CRN";
  payload.RefDtls = {
    PrecDocDtls: [
      {
        InvNo: invoice.invoiceNumber,
        InvDt: formatDate(invoice.invoiceDate),
        OthRefNo: referenceInvoiceIrn
      }
    ]
  };

  return payload;
}

export function buildDebitNoteIrnPayload(params: {
  debitNote: any;
  referenceInvoiceIrn: string;
}): DebitNoteIrnPayloadDTO {
  // Basic implementation for now
  return {
    debitNote: {
      number: params.debitNote.debitNoteNumber,
      date: formatDate(params.debitNote.createdAt),
      taxableAmount: Number(params.debitNote.taxableAmount || 0),
      total: Number(params.debitNote.total || 0),
    },
    referenceInvoiceIrn: params.referenceInvoiceIrn
  } as any;
}

export function buildTravelInvoiceIrnPayload(
  snapshot: any,
  travelInvoice: any
): IrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(travelInvoice.purchaseOrder?.account?.gstNumber, "Buyer GSTIN");
  requireField(travelInvoice.purchaseOrder?.account?.stateCode, "Buyer State Code");

  const subtotal = toNumber(travelInvoice.subtotal, 0);
  const handlingDiscountAmount = toNumber(travelInvoice.handlingDiscountAmount, 0);
  const taxableWithHandling = round2(subtotal + handlingDiscountAmount);

  const cgstAmount = toNumber(travelInvoice.cgst, 0);
  const sgstAmount = toNumber(travelInvoice.sgst, 0);
  const totalTax = round2(cgstAmount + sgstAmount);
  const grossTotal = round2(taxableWithHandling + totalTax);

  const getRate = (taxAmount: number) => {
    if (!taxableWithHandling || taxAmount <= 0) return 0;
    return round2((taxAmount / taxableWithHandling) * 100);
  };

  const cgstRate = getRate(cgstAmount);
  const sgstRate = getRate(sgstAmount);

  const preciseTotal = round2(taxableWithHandling + totalTax);
  const roundedTotal = Math.round(preciseTotal);
  const rndOffAmt = round2(roundedTotal - preciseTotal);

  const { filterTravelItems } = require("../utils/travelService");
  const poItems = travelInvoice.purchaseOrder?.items || [];
  const poServiceType = travelInvoice.purchaseOrder?.serviceType;
  const travelItems = filterTravelItems(poItems, poServiceType);
  const prdDesc = travelItems.length > 0 && travelItems[0].description
    ? `Travel Service Location : ${travelItems[0].description}`
    : "Travel Service Location";

  const poUnitPrice = travelItems.length > 0 ? toNumber(travelItems[0].unitPrice, 0) : 0;
  const itemQty = poUnitPrice > 0 ? round2(subtotal / poUnitPrice) : 1;
  const itemUnitPrice = poUnitPrice > 0 ? poUnitPrice : subtotal;

  const itemList: IrnPayloadItem[] = [
    {
      SlNo: "1",
      PrdDesc: sanitizeForGst(prdDesc),
      IsServc: "Y",
      HsnCd: "998719",
      Qty: itemQty,
      Unit: "NOS",
      UnitPrice: itemUnitPrice,
      TotAmt: subtotal,
      Discount: 0,
      OthChrg: handlingDiscountAmount,
      AssAmt: taxableWithHandling,
      GstRt: round2(cgstRate + sgstRate),
      CgstAmt: cgstAmount,
      SgstAmt: sgstAmount,
      IgstAmt: 0,
      CesAmt: 0,
      StateCesAmt: 0,
      TotItemVal: preciseTotal,
    },
  ];

  return {
    Version: "1.1",
    // ... TranDtls same ...
    TranDtls: {
      TaxSch: "GST",
      SupTyp: "B2B",
      RegRev: "N",
      EcmGstin: null,
      IgstOnIntra: "N",
    },
    DocDtls: {
      Typ: "INV",
      No: travelInvoice.trNumber,
      Dt: formatDate(travelInvoice.invoiceDate),
    },
    SellerDtls: {
      Gstin: snapshot.gstin,
      LglNm: sanitizeForGst(snapshot.legalName),
      TrdNm: sanitizeForGst(snapshot.companyName),
      Addr1: sanitizeForGst(snapshot.address),
      Addr2: null,
      Loc: sanitizeForGst(snapshot.invoiceCity),
      Pin: Number(snapshot.pincode),
      Stcd: snapshot.invoiceStateCode,
      Ph: snapshot.invoicePhone?.[0] || null,
      Em: snapshot.invoiceEmail || null,
    },
    BuyerDtls: {
      Gstin: travelInvoice.purchaseOrder.account.gstNumber,
      LglNm: sanitizeForGst(travelInvoice.purchaseOrder.account.companyName),
      TrdNm: null,
      Pos: travelInvoice.purchaseOrder.account.stateCode || snapshot.invoiceStateCode,
      Addr1: sanitizeForGst(travelInvoice.purchaseOrder.account.address) || "N/A",
      Addr2: null,
      Loc: sanitizeForGst(travelInvoice.purchaseOrder.account.city) || "N/A",
      Pin: Number(travelInvoice.purchaseOrder.account.pincode) || 999999,
      Stcd: travelInvoice.purchaseOrder.account.stateCode || "00",
      Ph: null,
      Em: travelInvoice.purchaseOrder.account.email || null,
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: taxableWithHandling,
      CgstVal: cgstAmount,
      SgstVal: sgstAmount,
      IgstVal: 0,
      CesVal: 0,
      StCesVal: 0,
      Discount: 0,
      OthChrg: 0,
      RndOffAmt: rndOffAmt,
      TotInvVal: roundedTotal,
    }
  };
}
