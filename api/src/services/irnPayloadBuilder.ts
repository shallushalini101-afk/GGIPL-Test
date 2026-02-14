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

export function buildTravelInvoiceIrnPayload(
  snapshot: any,
  travelInvoice: any
): IrnPayloadDTO {
  requireField(snapshot.gstin, "Seller GSTIN");
  requireField(snapshot.invoiceStateCode, "Seller State Code");
  requireField(snapshot.invoiceCity, "Seller City");
  requireField(travelInvoice.purchaseOrder?.account?.gstNumber, "Buyer GSTIN");
  requireField(travelInvoice.purchaseOrder?.account?.stateCode, "Buyer State Code");

  const itemList = travelInvoice.items.map((item: any, index: number) => {
    // Determine SAC based on category (9964: Passenger Transport, 9963: Accommodation)
    let sac = "9964";
    const category = (item.category || "").toLowerCase();
    if (category.includes("hotel") || category.includes("room") || category.includes("stay")) {
      sac = "9963";
    }

    const qty = Number(item.quantity) || 1;
    const rate = Number(item.rate) || 0;
    const gstRate = Number(item.gstRate) || 0;

    // For travel invoices, the item 'amount' is usually inclusive or pre-calculated.
    // We assume AssAmt is pre-tax value.
    const assAmt = Number(item.amount);
    const taxAmt = (assAmt * gstRate) / 100;
    const cgstAmt = taxAmt / 2;
    const sgstAmt = taxAmt / 2;

    return {
      SlNo: String(index + 1),
      PrdDesc: `${item.category}: ${item.description}`,
      IsServc: "Y",
      HsnCd: sac,
      Qty: qty,
      Unit: "OTH",
      UnitPrice: rate,
      TotAmt: assAmt,
      AssAmt: assAmt,
      GstRt: gstRate,
      CgstAmt: cgstAmt,
      SgstAmt: sgstAmt,
      IgstAmt: 0,
      TotItemVal: assAmt + taxAmt,
    };
  });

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
      No: travelInvoice.trNumber,
      Dt: formatDate(travelInvoice.invoiceDate),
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
      Gstin: travelInvoice.purchaseOrder.account.gstNumber,
      LglNm: travelInvoice.purchaseOrder.account.companyName,
      TrdNm: null,
      Pos: travelInvoice.purchaseOrder.account.stateCode || snapshot.invoiceStateCode,
      Addr1: travelInvoice.purchaseOrder.account.address || "N/A",
      Addr2: null,
      Loc: travelInvoice.purchaseOrder.account.city || "N/A",
      Pin: Number(travelInvoice.purchaseOrder.account.pincode) || 999999,
      Stcd: travelInvoice.purchaseOrder.account.stateCode || "00",
      Ph: null,
      Em: travelInvoice.purchaseOrder.account.email || null,
    },
    ItemList: itemList,
    ValDtls: {
      AssVal: Number(travelInvoice.subtotal),
      CgstVal: Number(travelInvoice.cgst),
      SgstVal: Number(travelInvoice.sgst),
      IgstVal: 0,
      TotInvVal: Number(travelInvoice.total),
    }
  };
}
