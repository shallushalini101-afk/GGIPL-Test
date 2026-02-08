import PDFDocument from "pdfkit";
import QRCode from "qrcode";

export type DocumentPdfInfo = { label: string; value: string };

export type DocumentPdfParty = {
  name: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  gstin: string;
};

export type DocumentPdfItem = {
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rate: number;
  taxableAmount: number;
  cgstRate: number;
  sgstRate: number;
  igstRate: number;
};

export type DocumentPdfTotals = { label: string; amount: number; bold?: boolean };

export type DocumentPdfExtraTable = {
  title?: string;
  columns: string[];
  rows: string[][];
  columnWidths?: number[];
};

export type DocumentPdfIRN = {
  irnNumber: string;
  ackNumber?: string;
  ackDate?: string;
  signedQr?: string;
};

export type DocumentPdfDTO = {
  title: string;
  copyLabel?: string;
  subtitle?: string;
  sectionTitle?: string;
  company: {
    name: string;
    legalName?: string;
    address: string;
    city: string;
    pincode: string;
    state: string;
    stateCode?: string;
    gstin?: string;
    pan?: string;
    gstRange?: string;
    gstDivision?: string;
    gstCommissionerate?: string;
    phone?: string;
    email?: string;
  };
  documentInfoLeft: DocumentPdfInfo[];
  documentInfoRight: DocumentPdfInfo[];
  buyer?: DocumentPdfParty;
  consignee?: DocumentPdfParty;
  items: DocumentPdfItem[];
  totals: DocumentPdfTotals[];
  irn?: DocumentPdfIRN;
  notes?: string[];
  reason?: string;
  extraTables?: DocumentPdfExtraTable[];
};

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const text = (val: string | number | null | undefined, fallback = "-") =>
  String(val ?? "").trim() || fallback;

export async function renderDocumentPdf(dto: DocumentPdfDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 30 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;
  let y = doc.page.margins.top;

  const lineGap = 4;
  const advance = (textValue: string, fontSize = 9, width = pageWidth) => {
    doc.fontSize(fontSize);
    return doc.heightOfString(textValue, { width }) + lineGap;
  };

  doc.lineWidth(1).rect(left, y, pageWidth, 30).stroke();
  doc.fontSize(12).font("Helvetica-Bold").text(dto.title, left, y + 8, { width: pageWidth, align: "center" });
  if (dto.copyLabel) {
    doc.fontSize(8).font("Helvetica").text(dto.copyLabel, left, y + 10, { width: pageWidth - 5, align: "right" });
  }
  y += 38;

  if (dto.subtitle) {
    doc.fontSize(9).font("Helvetica-Bold").text(dto.subtitle, left, y, { width: pageWidth, align: "center" });
    y += advance(dto.subtitle, 9);
  }

  doc.fontSize(18).font("Helvetica-Bold").text(text(dto.company.legalName || dto.company.name, dto.company.name), left, y, { width: pageWidth, align: "center" });
  y += advance(dto.company.name, 18);

  const companyLine = `${text(dto.company.address)}${dto.company.city ? ", " + dto.company.city : ""}${dto.company.pincode ? " - " + dto.company.pincode : ""}.`;
  doc.fontSize(9).font("Helvetica").text(companyLine, left, y, { width: pageWidth, align: "center" });
  y += advance(companyLine, 9);
  const contactLine = `Phone: ${text(dto.company.phone)}. Email: ${text(dto.company.email)}.`;
  doc.text(contactLine, left, y, { width: pageWidth, align: "center" });
  y += advance(contactLine, 9);

  const sectionTitle = dto.sectionTitle || "Document details";
  doc.lineWidth(1).rect(left, y, pageWidth, 20).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text(sectionTitle, left, y + 5, { width: pageWidth, align: "center" });
  y += 25;

  if (dto.irn) {
    const irnBoxHeight = 84;
    doc.rect(left, y, pageWidth, irnBoxHeight).stroke();
    const irnTextStart = y + 20;
    doc.fontSize(9).font("Helvetica")
      .text(`Ack No : ${text(dto.irn.ackNumber)}`, left + 8, irnTextStart)
      .text(`Ack Date : ${text(dto.irn.ackDate)}`, left + 8, irnTextStart + 16)
      .text(`IRN No : ${text(dto.irn.irnNumber)}`, left + 8, irnTextStart + 32, { width: pageWidth - 120 });
    const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
    if (qrValue) {
      const qrDataUrl = await QRCode.toDataURL(qrValue);
      const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
      const qrBuffer = Buffer.from(base64, "base64");
      doc.image(qrBuffer, left + pageWidth - 80, y + 8, { width: 68, height: 68 });
    }
    y += irnBoxHeight + 6;
  }

  const infoLines = Math.max(dto.documentInfoLeft.length, dto.documentInfoRight.length);
  const infoBoxHeight = Math.max(60, infoLines * 16 + 12);
  doc.rect(left, y, pageWidth, infoBoxHeight).stroke();
  const mid = left + pageWidth / 2;
  doc.fontSize(9).font("Helvetica");
  dto.documentInfoLeft.forEach((row, idx) => {
    doc.text(`${row.label} : ${text(row.value)}`, left + 8, y + 8 + idx * 16);
  });
  dto.documentInfoRight.forEach((row, idx) => {
    doc.text(`${row.label} : ${text(row.value)}`, mid, y + 8 + idx * 16, { width: pageWidth / 2 - 12 });
  });
  y += infoBoxHeight;

  if (dto.buyer) {
    const buyerBoxHeight = 96;
    const consignee = dto.consignee || dto.buyer;
    doc.rect(left, y, pageWidth / 2, buyerBoxHeight).stroke();
    doc.rect(left + pageWidth / 2, y, pageWidth / 2, buyerBoxHeight).stroke();
    doc.fontSize(9).font("Helvetica-Bold").text("Details of Buyer (Bill To)", left + 8, y + 6);
    doc.fontSize(9).font("Helvetica-Bold").text("Details of Consignee (Ship to)", left + pageWidth / 2 + 8, y + 6);
    doc.font("Helvetica")
      .text(`Name : ${text(dto.buyer.name)}`, left + 8, y + 22)
      .text(`Address : ${text(dto.buyer.address)}, ${text(dto.buyer.city)} - ${text(dto.buyer.pincode)}`, left + 8, y + 38, { width: pageWidth / 2 - 16 })
      .text(`State : ${text(dto.buyer.state)}`, left + 8, y + 70)
      .text(`State Code : ${text(dto.buyer.stateCode)}`, left + 140, y + 70)
      .text(`GSTIN No : ${text(dto.buyer.gstin)}`, left + 8, y + 84);

    doc.font("Helvetica")
      .text(`Name : ${text(consignee.name)}`, left + pageWidth / 2 + 8, y + 22)
      .text(`Address : ${text(consignee.address)}, ${text(consignee.city)} - ${text(consignee.pincode)}`, left + pageWidth / 2 + 8, y + 38, { width: pageWidth / 2 - 16 })
      .text(`State : ${text(consignee.state)}`, left + pageWidth / 2 + 8, y + 70)
      .text(`State Code : ${text(consignee.stateCode)}`, left + pageWidth / 2 + 140, y + 70)
      .text(`GSTIN No : ${text(consignee.gstin)}`, left + pageWidth / 2 + 8, y + 84);
    y += buyerBoxHeight + 10;
  }

  if (dto.reason) {
    doc.fontSize(9).font("Helvetica-Bold").text("Reason", left, y);
    y += 12;
    doc.fontSize(9).font("Helvetica").text(dto.reason, left, y, { width: pageWidth });
    y += 20;
  }

  const colWidths = [20, 140, 50, 25, 30, 45, 55, 30, 35, 30, 35, 40];
  const headers = [
    "Sl No",
    "Item Description",
    "HSN/SAC",
    "Qty",
    "Unit",
    "Price",
    "Taxable Value",
    "CGST %",
    "CGST Amt",
    "SGST %",
    "SGST Amt",
    "Total",
  ];
  const rowHeight = 24;
  let x = left;
  doc.rect(left, y, pageWidth, rowHeight).stroke();
  doc.fontSize(8).font("Helvetica-Bold");
  headers.forEach((h, i) => {
    doc.text(h, x + 2, y + 6, { width: colWidths[i] - 4, align: "center" });
    x += colWidths[i];
  });
  y += rowHeight;

  const items = dto.items.length > 0 ? dto.items : [
    { description: "-", hsnSac: "-", quantity: 0, unit: "-", rate: 0, taxableAmount: 0, cgstRate: 0, sgstRate: 0, igstRate: 0 },
  ];

  doc.font("Helvetica").fontSize(8);
  items.forEach((item, idx) => {
    x = left;
    doc.rect(left, y, pageWidth, rowHeight).stroke();
    const taxable = Number(item.taxableAmount || 0);
    const cgstAmt = taxable * (Number(item.cgstRate || 0) / 100);
    const sgstAmt = taxable * (Number(item.sgstRate || 0) / 100);
    const igstAmt = taxable * (Number(item.igstRate || 0) / 100);
    const total = taxable + cgstAmt + sgstAmt + igstAmt;

    const row = [
      String(idx + 1),
      item.description,
      item.hsnSac,
      String(item.quantity),
      item.unit,
      rupee(Number(item.rate || 0)),
      rupee(taxable),
      String(item.cgstRate || 0),
      rupee(cgstAmt),
      String(item.sgstRate || 0),
      rupee(sgstAmt),
      rupee(total),
    ];

    row.forEach((val, i) => {
      doc.text(val, x + 2, y + 6, { width: colWidths[i] - 4, align: i === 1 ? "left" : "center" });
      x += colWidths[i];
    });
    y += rowHeight;
  });

  const totalsHeight = Math.max(50, dto.totals.length * 16 + 12);
  doc.rect(left, y, pageWidth, totalsHeight).stroke();
  doc.fontSize(9).font("Helvetica");
  dto.totals.forEach((line, idx) => {
    const lineY = y + 8 + idx * 16;
    if (line.bold) {
      doc.font("Helvetica-Bold");
    } else {
      doc.font("Helvetica");
    }
    doc.text(line.label, left + pageWidth - 180, lineY);
    doc.text(rupee(line.amount), left + pageWidth - 70, lineY, { align: "right", width: 60 });
  });
  y += totalsHeight + 10;

  if (dto.notes && dto.notes.length > 0) {
    doc.fontSize(8).font("Helvetica");
    doc.text("Terms & Conditions:", left, y);
    dto.notes.forEach((note, idx) => {
      doc.text(`${idx + 1}. ${note}`, left, y + 12 + idx * 12);
    });
    y += 12 + dto.notes.length * 12 + 6;
  }

  if (dto.extraTables && dto.extraTables.length > 0) {
    dto.extraTables.forEach((table) => {
      if (table.title) {
        doc.fontSize(9).font("Helvetica-Bold").text(table.title, left, y, { width: pageWidth, align: "center" });
        y += 14;
      }
      const widths = table.columnWidths || Array.from({ length: table.columns.length }, () => Math.floor(pageWidth / table.columns.length));
      x = left;
      doc.rect(left, y, pageWidth, rowHeight).stroke();
      doc.fontSize(8).font("Helvetica-Bold");
      table.columns.forEach((h, i) => {
        doc.text(h, x + 2, y + 6, { width: widths[i] - 4, align: "center" });
        x += widths[i];
      });
      y += rowHeight;

      doc.font("Helvetica").fontSize(8);
      table.rows.forEach((rowVals) => {
        x = left;
        doc.rect(left, y, pageWidth, rowHeight).stroke();
        rowVals.forEach((val, i) => {
          doc.text(val, x + 2, y + 6, { width: widths[i] - 4, align: i === 1 ? "left" : "center" });
          x += widths[i];
        });
        y += rowHeight;
      });
      y += 10;
    });
  }

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}