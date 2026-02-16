import { assembleTravelInvoicePrint } from "./travelInvoiceAssembler";
import { renderDocumentPdf, type DocumentPdfDTO } from "./documentPdfRenderer";
import { amountToWords } from "../utils/amountToWords";
import path from "node:path";
import { roundOffTotal } from "../utils/rounding";

const defaultNotes = [
  "All disputes subject to Bangalore Jurisdiction only.",
  "No Claim for damage of goods will be Considered unless made within 24 hours from receipt of goods.",
  "Interest @24% per annum will be charged, if not paid on due date.",
  "certified that the particulars given above are true and correct.",
];

export async function generateTravelInvoicePdf(id: string) {
  const dto = await assembleTravelInvoicePrint(id);
  const roundedInvoiceTotal = roundOffTotal(Number(dto.total || 0));

  const cgstRate = dto.subtotal ? (dto.cgst / dto.subtotal) * 100 : 0;
  const sgstRate = dto.subtotal ? (dto.sgst / dto.subtotal) * 100 : 0;
  const taxRate = cgstRate + sgstRate;

  const doc: DocumentPdfDTO = {
    title: "SERVICE INVOICE",
    copyLabels: ["ORIGINAL", "DUPLICATE", "TRIPLICATE"],
    subtitle: "(Service Tax Invoice under Rule 54 & Section 31 of GST - 2017)",
    sectionTitle: "e-Service Invoice details",
    company: {
      name: dto.company.companyName,
      legalName: dto.company.companyName,
      address: dto.company.address,
      city: dto.company.city,
      pincode: dto.company.pincode,
      state: dto.company.state,
      gstin: dto.company.gstin,
      pan: dto.company.pan,
      gstRange: dto.company.gstRange,
      gstDivision: dto.company.gstDivision,
      gstCommissionerate: dto.company.gstCommissionerate,
      phone: dto.company.phone,
      email: dto.company.email,
      logoUrl: dto.company.logoUrl || path.resolve(__dirname, "../../../assets/gg-icon.png"),
    },
    documentInfoLeft: [
      { label: "GSTIN No", value: dto.company.gstin },
      { label: "PAN No", value: dto.company.pan },
      { label: "Invoice No", value: dto.trNumber },
      { label: "P.O. No", value: dto.poNumber },
    ],
    documentInfoRight: [
      { label: "Date", value: dto.invoiceDate },
      { label: "PO Date", value: dto.poDate },
      { label: "Range", value: dto.company.gstRange },
      { label: "Division", value: dto.company.gstDivision },
      { label: "Commissionerate", value: dto.company.gstCommissionerate },
    ],
    poDate: dto.poDate,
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
        description: "Travel Service Location",
        hsnSac: "998719",
        quantity: 1,
        unit: "NOS",
        rate: dto.subtotal,
        taxableAmount: dto.subtotal,
        cgstRate,
        sgstRate,
        igstRate: 0,
        cgstAmount: Number(dto.cgst || 0),
        sgstAmount: Number(dto.sgst || 0),
        totalAmount: Number(dto.total || 0),
      },
    ],
    totals: [
      { label: "Taxable Value", amount: Number(dto.subtotal || 0) },
      { label: "CGST Total", amount: Number(dto.cgst || 0) },
      { label: "SGST Total", amount: Number(dto.sgst || 0) },
      { label: "Invoice Total", amount: roundedInvoiceTotal, bold: true },
    ],
    preparedBy: "GG Instruments Pvt Ltd",
    checkedBy: "GG Instruments Pvt Ltd",
    amountInWords: amountToWords(roundedInvoiceTotal),
    displayTotalAmount: roundedInvoiceTotal,
    irn: dto.irn
      ? {
        irnNumber: dto.irn.irnNumber,
        signedQr: dto.irn.signedQr,
        ackNumber: dto.irn.ackNo,
        ackDate: dto.irn.ackDate,
      }
      : undefined,
    notes: defaultNotes,
    extraTables: [
      {
        title: `Details for invoice no. ${dto.trNumber} dated ${dto.invoiceDate}`,
        columns: ["From - To Date", "Description", "Travel by", "Receipt no", "Taxable", "Total (Incl. Tax)"],
        columnWidths: [145, 110, 65, 65, 70, 70],
        columnAligns: ["center", "left", "center", "center", "right", "right"],
        rows: dto.items.map((it) => [
          `${it.fromDate} - ${it.toDate}`,
          it.description,
          it.category,
          it.receiptNumber,
          Number(it.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          Number((it.amount || 0) * (1 + taxRate / 100)).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        ]).concat([
          [
            "",
            "",
            "",
            "Total Expenses",
            Number(dto.subtotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            Number(roundedInvoiceTotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          ],
        ]),
      },
    ],
  };

  return renderDocumentPdf(doc);
}
