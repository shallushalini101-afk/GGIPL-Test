import path from "path";
import fs from "fs";
import { assembleInvoicePrint } from "./invoiceAssembler";
import { assembleCreditNotePrint } from "./creditNoteAssembler";
import { assembleDebitNotePrint } from "./debitNoteAssembler";
import { renderDocumentPdf, type DocumentPdfDTO, type DocumentPdfItem, type DocumentPdfTotals } from "./documentPdfRenderer";
import { amountToWords } from "../utils/amountToWords";
import { getStateName } from "../utils/indiaStates";


const defaultNotes = [
  "All disputes subject to Bangalore Jurisdiction only.",
  "No claim for damage of goods will be considered unless made within 24 hours.",
  "Interest @24% per annum will be charged if not paid on due date.",
];

function toItems(items: Array<{ description: string; quantity: number; rate: number; hsnSac: string; unit?: string; cgstRate: number; sgstRate: number; igstRate?: number; amount: number; taxableAmount?: number; cgstAmount?: number; sgstAmount?: number; igstAmount?: number; totalAmount?: number }>): DocumentPdfItem[] {
  return items.map((item) => ({
    description: item.description,
    hsnSac: item.hsnSac,
    quantity: Number(item.quantity || 0),
    unit: item.unit || "Nos",
    rate: Number(item.rate || 0),
    taxableAmount: Number(item.taxableAmount ?? item.amount ?? 0),
    cgstRate: Number(item.cgstRate || 0),
    sgstRate: Number(item.sgstRate || 0),
    igstRate: Number(item.igstRate || 0),
    cgstAmount: item.cgstAmount != null ? Number(item.cgstAmount || 0) : undefined,
    sgstAmount: item.sgstAmount != null ? Number(item.sgstAmount || 0) : undefined,
    igstAmount: item.igstAmount != null ? Number(item.igstAmount || 0) : undefined,
    totalAmount: item.totalAmount != null ? Number(item.totalAmount || 0) : undefined,
  }));
}

export async function generateInvoicePdf(invoiceId: string) {
  const dto = await assembleInvoicePrint(invoiceId);

  const totals: DocumentPdfTotals[] = [
    { label: "Taxable Value", amount: Number(dto.subtotal || 0) },
    { label: "CGST Total", amount: Number(dto.cgst || 0) },
    { label: "SGST Total", amount: Number(dto.sgst || 0) },
  ];
  if (Number(dto.igst || 0) > 0) {
    totals.push({ label: "IGST Total", amount: Number(dto.igst || 0) });
  }
  totals.push({ label: "Invoice Total", amount: Number(dto.total || 0), bold: true });

  const isTravel = dto.serviceType === "TRAVEL";
  const travelTable =
    isTravel && dto.travelItems && dto.travelItems.length > 0
      ? [{
        title: "Travel Invoice Items",
        columns: ["From - To", "Mode", "Receipt #", "Category", "Description", "Amount"],
        columnWidths: [90, 60, 80, 80, 170, 70],
        rows: dto.travelItems.map((item) => ([
          `${item.fromDate} - ${item.toDate}`,
          item.mode,
          item.receiptNo,
          item.category,
          item.description,
          Number(item.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        ])),
      }]
      : undefined;

  const doc: DocumentPdfDTO = {
    title: "SERVICE INVOICE",
    copyLabels: ["ORIGINAL", "DUPLICATE", "TRIPLICATE"],
    subtitle: "(Service Tax Invoice under Rule 54 & Section 31 of GST - 2017)",
    sectionTitle: "e-Service Invoice details",
    amountInWords: amountToWords(Number(dto.total || 0)),
    preparedBy: "GG Instruments Pvt Ltd",
    checkedBy: "GG Instruments Pvt Ltd",
    company: {
      name: dto.company.companyName,
      legalName: dto.company.legalName,
      address: dto.company.address,
      city: dto.company.invoiceCity,
      pincode: dto.company.pincode,
      state: getStateName(dto.company.state),
      stateCode: dto.company.invoiceStateCode,
      gstin: dto.company.gstin,
      pan: dto.company.pan,
      gstRange: dto.company.gstRange,
      gstDivision: dto.company.gstDivision,
      gstCommissionerate: dto.company.gstCommissionerate,
      phone: Array.isArray(dto.company.invoicePhone) ? dto.company.invoicePhone.join(", ") : dto.company.invoicePhone,
      email: dto.company.invoiceEmail,
      logoUrl: dto.company.logoUrl || [
        path.resolve(process.cwd(), "assets/gg-logo.png"),
        path.resolve(process.cwd(), "api/assets/gg-logo.png"),
        path.resolve(__dirname, "../../../assets/gg-logo.png")
      ].find(p => fs.existsSync(p)) || "",
    },
    documentInfoLeft: [
      { label: "GSTIN No", value: dto.company.gstin },
      { label: "PAN No", value: dto.company.pan },
      { label: "Invoice No", value: dto.invoiceNumber },
      { label: "P.O. No", value: dto.poNumber },
    ],
    documentInfoRight: [
      { label: "Range", value: dto.company.gstRange },
      { label: "Division", value: dto.company.gstDivision },
      { label: "Commissionerate", value: dto.company.gstCommissionerate },
      { label: "Date", value: dto.invoiceDate },
      { label: "PO Date", value: dto.poDate },
    ],
    poNumber: dto.poNumber,
    poDate: dto.poDate,
    invoiceNumber: dto.invoiceNumber,
    invoiceDate: dto.invoiceDate,
    buyer: {
      name: dto.account.companyName,
      address: dto.account.address || "",
      city: dto.account.city || "",
      state: getStateName(dto.account.state || "") || dto.account.state || "",
      stateCode: dto.account.stateCode || "",
      pincode: dto.account.pincode || "",
      gstin: dto.account.gstNumber,
    },
    items: toItems(dto.items),
    totals,
    irn: dto.irn
      ? {
        irnNumber: dto.irn.irnNumber,
        signedQr: dto.irn.signedQr,
        ackNumber: dto.irn.ackNumber,
        ackDate: dto.irn.ackDate,
      }
      : undefined,
    notes: dto.company.footerNote ? [dto.company.footerNote] : defaultNotes,
    extraTables: travelTable,
  };

  return renderDocumentPdf(doc);
}

export async function generateCreditNotePdf(creditNoteId: string) {
  const dto = await assembleCreditNotePrint(creditNoteId);
  const taxable = Number(dto.taxableAmount || 0);
  const gstTotal = Number(dto.cgst || 0) + Number(dto.sgst || 0) + Number(dto.igst || 0);
  const totalRate = taxable > 0 ? Number(((gstTotal / taxable) * 100).toFixed(2)) : 0;
  const igstRate = Number(dto.igst || 0) > 0 ? totalRate : 0;
  const cgstRate = Number(dto.igst || 0) > 0 ? 0 : Number((totalRate / 2).toFixed(2));
  const sgstRate = Number(dto.igst || 0) > 0 ? 0 : Number((totalRate / 2).toFixed(2));
  const refTypeLabel = dto.referenceInvoiceKind === "TRAVEL_INVOICE" ? "Travel Invoice" : "Invoice";
  const description = [
    `Rejection of ${refTypeLabel} Due to change in value`,
    `Selected ${refTypeLabel} during Credit Note creation - No: ${dto.referenceInvoiceNumber} | Date: ${dto.referenceInvoiceDate} | Employee: ${dto.employeeName}`,
  ].join("\n");

  const totals: DocumentPdfTotals[] = [
    { label: "Taxable Value", amount: Number(dto.taxableAmount || 0) },
  ];
  if (Number(dto.igst || 0) > 0) {
    totals.push({ label: "IGST", amount: Number(dto.igst || 0) });
  } else {
    totals.push(
      { label: "CGST", amount: Number(dto.cgst || 0) },
      { label: "SGST", amount: Number(dto.sgst || 0) }
    );
  }
  totals.push({ label: "Credit Note Total", amount: Number(dto.total || 0), bold: true });

  const doc: DocumentPdfDTO = {
    title: "CREDIT NOTE",
    copyLabels: ["ORIGINAL", "DUPLICATE", "TRIPLICATE"],
    sectionTitle: "Credit Note details",
    amountInWords: amountToWords(Number(dto.total || 0)),
    preparedBy: "GG Instruments Pvt Ltd",
    checkedBy: "GG Instruments Pvt Ltd",
    company: {
      name: dto.company.companyName,
      legalName: dto.company.legalName,
      address: dto.company.address,
      city: dto.company.invoiceCity,
      pincode: dto.company.pincode,
      state: dto.company.state,
      stateCode: dto.company.invoiceStateCode,
      gstin: dto.company.gstin,
      pan: dto.company.pan,
      gstRange: dto.company.gstRange,
      gstDivision: dto.company.gstDivision,
      gstCommissionerate: dto.company.gstCommissionerate,
      phone: Array.isArray(dto.company.invoicePhone) ? dto.company.invoicePhone.join(", ") : dto.company.invoicePhone,
      email: dto.company.invoiceEmail,
      logoUrl: dto.company.logoUrl || [
        path.resolve(process.cwd(), "assets/logo.png"),
        path.resolve(process.cwd(), "api/assets/logo.png"),
        path.resolve(__dirname, "../../../assets/logo.png")
      ].find(p => fs.existsSync(p)) || "",
    },
    documentInfoLeft: [
      { label: "Credit Invoice No", value: dto.creditNoteNumber },
      { label: "Date", value: dto.creditNoteDate },
      { label: "Reference Type", value: "Purchase Order" },
      { label: "PO Number", value: dto.poNumber },
    ],
    documentInfoRight: [
      { label: "PO Date", value: dto.poDate },
      { label: "GSTIN", value: dto.company.gstin },
      { label: "PAN", value: dto.company.pan },
    ],
    buyer: {
      name: dto.account.companyName,
      address: dto.account.address || "",
      city: dto.account.city || "",
      state: dto.account.state || "",
      stateCode: dto.account.stateCode || "",
      pincode: dto.account.pincode || "",
      gstin: dto.account.gstNumber,
    },
    items: [
      {
        description,
        hsnSac: dto.items?.[0]?.hsnSac || "-",
        quantity: 1,
        unit: "Nos",
        rate: taxable,
        taxableAmount: taxable,
        cgstRate,
        sgstRate,
        igstRate,
      },
    ],
    totals,
    irn: dto.irn
      ? {
        irnNumber: dto.irn.irnNumber,
        signedQr: dto.irn.signedQr,
        ackNumber: dto.irn.ackNumber,
        ackDate: dto.irn.ackDate,
      }
      : undefined,
    notes: defaultNotes,
    creditNoteNumber: dto.creditNoteNumber,
    creditNoteDate: dto.creditNoteDate,
    poNumber: dto.poNumber,
    poDate: dto.poDate,
  };

  return renderDocumentPdf(doc);
}

export async function generateDebitNotePdf(debitNoteId: string) {
  const dto = await assembleDebitNotePrint(debitNoteId);
  const taxable = Number(dto.taxableAmount || 0);
  const gstTotal = Number(dto.cgst || 0) + Number(dto.sgst || 0) + Number(dto.igst || 0);
  const totalRate = taxable > 0 ? Number(((gstTotal / taxable) * 100).toFixed(2)) : 0;
  const igstRate = Number(dto.igst || 0) > 0 ? totalRate : 0;
  const cgstRate = Number(dto.igst || 0) > 0 ? 0 : Number((totalRate / 2).toFixed(2));
  const sgstRate = Number(dto.igst || 0) > 0 ? 0 : Number((totalRate / 2).toFixed(2));
  const refTypeLabel = dto.referenceInvoiceKind === "TRAVEL_INVOICE" ? "Travel Invoice" : "Invoice";
  const description = [
    `Rejection of ${refTypeLabel} Due to change in value`,
    `Selected ${refTypeLabel} during Debit Note creation - No: ${dto.referenceInvoiceNumber} | Date: ${dto.referenceInvoiceDate} | Employee: ${dto.employeeName}`,
  ].join("\n");

  const totals: DocumentPdfTotals[] = [
    { label: "Taxable Value", amount: Number(dto.taxableAmount || 0) },
  ];
  if (Number(dto.igst || 0) > 0) {
    totals.push({ label: "IGST", amount: Number(dto.igst || 0) });
  } else {
    totals.push(
      { label: "CGST", amount: Number(dto.cgst || 0) },
      { label: "SGST", amount: Number(dto.sgst || 0) }
    );
  }
  totals.push({ label: "Debit Note Total", amount: Number(dto.total || 0), bold: true });

  const doc: DocumentPdfDTO = {
    title: "DEBIT NOTE",
    copyLabels: ["ORIGINAL", "DUPLICATE", "TRIPLICATE"],
    sectionTitle: "Debit Note details",
    amountInWords: amountToWords(Number(dto.total || 0)),
    preparedBy: "GG Instruments Pvt Ltd",
    checkedBy: "GG Instruments Pvt Ltd",
    company: {
      name: dto.company.companyName,
      legalName: dto.company.legalName,
      address: dto.company.address,
      city: dto.company.invoiceCity,
      pincode: dto.company.pincode,
      state: dto.company.state,
      stateCode: dto.company.invoiceStateCode,
      gstin: dto.company.gstin,
      pan: dto.company.pan,
      gstRange: dto.company.gstRange,
      gstDivision: dto.company.gstDivision,
      gstCommissionerate: dto.company.gstCommissionerate,
      phone: Array.isArray(dto.company.invoicePhone) ? dto.company.invoicePhone.join(", ") : dto.company.invoicePhone,
      email: dto.company.invoiceEmail,
      logoUrl: dto.company.logoUrl || path.resolve(__dirname, "../../../assets/gg-icon.png"),
    },
    documentInfoLeft: [
      { label: "Debit Invoice No", value: dto.debitNoteNumber },
      { label: "Date", value: dto.debitNoteDate },
      { label: "Reference Type", value: "Purchase Order" },
      { label: "PO Number", value: dto.poNumber },
    ],
    documentInfoRight: [
      { label: "PO Date", value: dto.poDate },
      { label: "GSTIN", value: dto.company.gstin },
      { label: "PAN", value: dto.company.pan },
    ],
    buyer: {
      name: dto.account.companyName,
      address: dto.account.address || "",
      city: dto.account.city || "",
      state: dto.account.state || "",
      stateCode: dto.account.stateCode || "",
      pincode: dto.account.pincode || "",
      gstin: dto.account.gstNumber,
    },
    items: [
      {
        description,
        hsnSac: "-",
        quantity: 1,
        unit: "Nos",
        rate: taxable,
        taxableAmount: taxable,
        cgstRate,
        sgstRate,
        igstRate,
      },
    ],
    totals,
    irn: dto.irn
      ? {
        irnNumber: dto.irn.irnNumber,
        signedQr: dto.irn.signedQr,
        ackNumber: dto.irn.ackNumber,
        ackDate: dto.irn.ackDate,
      }
      : undefined,
    notes: defaultNotes,
    debitNoteNumber: dto.debitNoteNumber,
    debitNoteDate: dto.debitNoteDate,
    poNumber: dto.poNumber,
    poDate: dto.poDate,
  };

  return renderDocumentPdf(doc);
}
