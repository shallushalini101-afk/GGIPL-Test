import { IrnPayloadDTO, TravelInvoiceIrnPayloadDTO, CreditNoteIrnPayloadDTO, DebitNoteIrnPayloadDTO } from "./documentIrnService";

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

export function buildIrnPayload(
  snapshot: any,
  invoice: any
): IrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(invoice.account?.gstNumber, "Buyer GSTIN");
  requireField(invoice.account?.stateCode, "Buyer State Code");

  const itemList = invoice.items.map((item: any, index: number) => ({
    SlNo: String(index + 1),
    PrdDesc: item.description,
    IsServc: "Y", // Our items are service items
    HsnCd: item.hsnSac,
    Qty: Number(item.quantity) || 1,
    Unit: "OTH", // Using OTH as default for services
    UnitPrice: Number(item.rate),
    TotAmt: Number(item.amount),
    AssAmt: Number(item.taxableAmount || item.amount),
    GstRt: (Number(item.cgstRate) || 0) + (Number(item.sgstRate) || 0) + (Number(item.igstRate) || 0),
    CgstAmt: Number(item.cgstAmount || 0),
    SgstAmt: Number(item.sgstAmount || 0),
    IgstAmt: Number(item.igstAmount || 0),
    TotItemVal: Number(item.totalAmount || 0),
  }));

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
      LglNm: snapshot.legalName,
      TrdNm: snapshot.companyName,
      Addr1: snapshot.address,
      Addr2: null,
      Loc: snapshot.invoiceCity,
      Pin: Number(snapshot.pincode),
      Stcd: snapshot.invoiceStateCode,
      Ph: snapshot.invoicePhone?.[0] || null,
      Em: snapshot.invoiceEmail || null,
    },
    BuyerDtls: {
      Gstin: invoice.account.gstNumber,
      LglNm: invoice.account.companyName,
      TrdNm: null,
      Pos: invoice.account.stateCode || snapshot.invoiceStateCode, // Default to seller's state if POS missing
      Addr1: invoice.account.address || "N/A",
      Addr2: null,
      Loc: invoice.account.city || "N/A",
      Pin: Number(invoice.account.pincode) || 999999, // Fallback pin
      Stcd: invoice.account.stateCode || "00",
      Ph: null,
      Em: invoice.account.email || null,
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: Number(invoice.subtotal),
      CgstVal: Number(invoice.cgst),
      SgstVal: Number(invoice.sgst),
      IgstVal: Number(invoice.igst),
      TotInvVal: Number(invoice.total),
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

export function buildTravelInvoiceIrnPayload(params: {
  travelInvoice: any;
}): TravelInvoiceIrnPayloadDTO {
  return {
    travelInvoice: {
      number: params.travelInvoice.trNumber,
      date: formatDate(params.travelInvoice.invoiceDate),
      taxableAmount: Number(params.travelInvoice.subtotal || 0),
      total: Number(params.travelInvoice.total || 0),
    }
  } as any;
}
