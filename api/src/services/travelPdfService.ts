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

export async function getTravelInvoiceDto(id: string): Promise<DocumentPdfDTO> {
  const dto = await assembleTravelInvoicePrint(id);
  const roundedInvoiceTotal = roundOffTotal(Number(dto.total || 0));

  const subtotal = Number(dto.subtotal || 0);
  const taxableWithHandling = Number((subtotal + Number(dto.handlingDiscountAmount || 0)).toFixed(2));
  const cgstAmount = Number(dto.cgst || 0);
  const sgstAmount = Number(dto.sgst || 0);
  const toRate = (taxAmount: number) => {
    if (!taxableWithHandling || taxAmount <= 0) return 0;
    return Number(((taxAmount / taxableWithHandling) * 100).toFixed(2));
  };

  const cgstRate = toRate(cgstAmount);
  const sgstRate = toRate(sgstAmount);

  return {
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
        description: dto.poTravelDescription || "Travel Service Location",
        hsnSac: "998719",
        quantity: dto.poQuantity,
        unit: dto.poUnit,
        rate: dto.poUnitPrice,
        taxableAmount: taxableWithHandling,
        cgstRate,
        sgstRate,
        igstRate: 0,
        cgstAmount,
        sgstAmount,
        totalAmount: Number(dto.total || 0),
      },
    ],
    totals: [
      { label: "Taxable Value", amount: taxableWithHandling },
      { label: "CGST Total", amount: Number(dto.cgst || 0) },
      { label: "SGST Total", amount: Number(dto.sgst || 0) },
      { label: "Total GST (CGST + SGST)", amount: Number(dto.cgst || 0) + Number(dto.sgst || 0) },
      { label: "Invoice Total", amount: roundedInvoiceTotal, bold: true },
    ],
    preparedBy: "GG Instruments Pvt Ltd",
    checkedBy: "GG Instruments Pvt Ltd",
    amountInWords: amountToWords(roundedInvoiceTotal),
    displayTotalAmount: roundedInvoiceTotal,
    hideQuantityColumn: false,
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
        columns: ["From - To Date", "Description", "Travel by", "Receipt no", "Amount"],
        columnWidths: [175, 145, 95, 95, 110],
        columnAligns: ["center", "left", "center", "center", "right"],
        rows: ((): string[][] => {
          const rows: string[][] = dto.items.map((it) => [
            it.fromDate === it.toDate ? it.fromDate : `${it.fromDate} - ${it.toDate}`,
            it.description,
            it.mode || it.category,
            it.receiptNumber,
            Number(it.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          ]);

          rows.push([
            "",
            "",
            "",
            "Total Expenses",
            Number(dto.subtotal || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
          ]);

          const discount = Number(dto.handlingDiscountAmount || 0);
          if (discount !== 0) {
            rows.push([
              "",
              "",
              "",
              discount < 0 ? "Discount" : "Handling Charges",
              discount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            ]);

            rows.push([
              "",
              "",
              "",
              "Taxable Value",
              taxableWithHandling.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
            ]);
          }

          return rows;
        })(),
      },
    ],
  };
}

export async function generateTravelInvoicePdf(id: string) {
  const doc = await getTravelInvoiceDto(id);
  return renderDocumentPdf(doc);
}
