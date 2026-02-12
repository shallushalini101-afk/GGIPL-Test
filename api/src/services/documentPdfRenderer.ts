import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "node:fs";
import path from "node:path";

export type DocumentPdfInfo = { label: string; value: string };

export type DocumentPdfParty = {
  name: string;
  address: string;
  city: string;
  state: string;
  stateCode: string;
  pincode: string;
  gstin: string;
  phone?: string | string[] | null;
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
  cgstAmount?: number;
  sgstAmount?: number;
  igstAmount?: number;
  totalAmount?: number;
};

export type DocumentPdfTotals = { label: string; amount: number; bold?: boolean };

export type DocumentPdfExtraTable = {
  title?: string;
  columns: string[];
  rows: string[][];
  columnWidths?: number[];
  columnAligns?: string[];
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
  copyLabels?: string[];
  subtitle?: string;
  sectionTitle?: string;
  amountInWords?: string;
  preparedBy?: string;
  checkedBy?: string;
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
    phone?: string | string[] | null;
    email?: string | null;
    logoUrl?: string;
  };
  documentInfoLeft: DocumentPdfInfo[];
  documentInfoRight: DocumentPdfInfo[];
  buyer?: DocumentPdfParty;
  consignee?: DocumentPdfParty;
  items: DocumentPdfItem[];
  totals: DocumentPdfTotals[];
  irn?: DocumentPdfIRN;
  notes?: string[];
  extraTables?: DocumentPdfExtraTable[];
};

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const text = (val: string | number | string[] | null | undefined, fallback = "-") =>
  String(val ?? "").trim() || fallback;

const EMBEDDED_LOGO_BASE64 =
  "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";

async function loadLogoSource(logoUrl?: string): Promise<Buffer | string | null> {
  const fs = require("fs");
  const path = require("path");

  // Define potential fallback paths
  const potentialPaths = [
    path.resolve(process.cwd(), "assets/gg-logo.png"),
    path.resolve(process.cwd(), "api/assets/gg-logo.png"),
    path.resolve(__dirname, "../../assets/gg-logo.png"),
    path.resolve(__dirname, "../../../assets/gg-logo.png"),
  ];

  // If a URL is provided, try to resolve it first
  if (logoUrl) {
    if (logoUrl.startsWith("http://") || logoUrl.startsWith("https://")) {
      try {
        const res = await fetch(logoUrl);
        if (res.ok) {
          const arr = await res.arrayBuffer();
          return Buffer.from(arr);
        }
      } catch (e) {
        console.error("Failed to fetch logo from URL:", logoUrl, e);
      }
    } else if (!logoUrl.startsWith("data:")) {
      // Treating as file path
      const resolved = path.isAbsolute(logoUrl) ? logoUrl : path.resolve(logoUrl);
      if (fs.existsSync(resolved)) return resolved;
      // checks if the path exists relative to process.cwd
      const resolvedRelative = path.resolve(process.cwd(), logoUrl);
      if (fs.existsSync(resolvedRelative)) return resolvedRelative;
    }
  }

  // Fallback: Check all potential paths
  for (const p of potentialPaths) {
    if (fs.existsSync(p)) {
      return p;
    }
  }

  console.error("Logo not found in any checked path:", potentialPaths);
  return null;
}

export async function renderDocumentPdf(dto: DocumentPdfDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 30 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const logoSource = await loadLogoSource(dto.company.logoUrl);
  const brandColor = "#D40000";
  const copyLabels =
    dto.copyLabels && dto.copyLabels.length > 0
      ? dto.copyLabels
      : dto.copyLabel
        ? [dto.copyLabel]
        : [undefined];

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;

  const lineGap = 4;
  const advance = (textValue: string, fontSize = 9, width = pageWidth) => {
    doc.fontSize(fontSize);
    return doc.heightOfString(textValue, { width }) + lineGap;
  };

  const renderPage = async (copyLabel?: string) => {
    let y = doc.page.margins.top;
    doc.lineWidth(1).rect(left, y, pageWidth, 30).stroke();
    doc.fontSize(12).font("Helvetica-Bold").text(dto.title, left, y + 8, { width: pageWidth, align: "center" });
    if (copyLabel) {
      doc.fontSize(8).font("Helvetica").text(copyLabel, left, y + 10, { width: pageWidth - 5, align: "right" });
    }
    y += 38;

    if (dto.subtitle) {
      doc.fontSize(9).font("Helvetica-Bold").text(dto.subtitle, left, y, { width: pageWidth, align: "center" });
      y += advance(dto.subtitle, 9);
    }

    const companyName = "GG Instruments Pvt Ltd";
    doc.fontSize(18).font("Helvetica-Bold");
    if (logoSource) {
      // Render Logo Centered and Larger, skip text
      doc.image(logoSource, left + pageWidth / 2 - 100, y + 15, { width: 200 });
      y += 50; // Reduced spacing so text below isn't pushed down too much
    } else {
      // Fallback to Text if no logo
      doc.fillColor(brandColor).text(companyName, left, y, { align: "center", width: pageWidth });
      y += doc.heightOfString(companyName);
    }
    y += 5; // Spacing after logo/header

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
      const buyerBoxHeight = 112;
      const consignee = dto.consignee || dto.buyer;
      doc.rect(left, y, pageWidth / 2, buyerBoxHeight).stroke();
      doc.rect(left + pageWidth / 2, y, pageWidth / 2, buyerBoxHeight).stroke();
      doc.fontSize(9).font("Helvetica-Bold").text("Details of Buyer (Bill To)", left + 8, y + 6);
      doc.fontSize(9).font("Helvetica-Bold").text("Details of Consignee (Ship to)", left + pageWidth / 2 + 8, y + 6);
      doc.font("Helvetica")
        .text(`Name : ${text(dto.buyer.name)}`, left + 8, y + 22)
        .text(`Address : ${text(dto.buyer.address)}, ${text(dto.buyer.city)} - ${text(dto.buyer.pincode)}`, left + 8, y + 38, { width: pageWidth / 2 - 16 })
        .text(`State : ${text(dto.buyer.state)}`, left + 8, y + 68)
        .text(`State Code : ${text(dto.buyer.stateCode)}`, left + 8, y + 82)
        .text(`GSTIN No : ${text(dto.buyer.gstin)}`, left + 8, y + 96);

      doc.font("Helvetica")
        .text(`Name : ${text(consignee.name)}`, left + pageWidth / 2 + 8, y + 22)
        .text(`Address : ${text(consignee.address)}, ${text(consignee.city)} - ${text(consignee.pincode)}`, left + pageWidth / 2 + 8, y + 38, { width: pageWidth / 2 - 16 })
        .text(`State : ${text(consignee.state)}`, left + pageWidth / 2 + 8, y + 68)
        .text(`State Code : ${text(consignee.stateCode)}`, left + pageWidth / 2 + 8, y + 82)
        .text(`GSTIN No : ${text(consignee.gstin)}`, left + pageWidth / 2 + 8, y + 96);
      y += buyerBoxHeight + 10;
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
    const baseRowHeight = 24;
    let x = left;
    doc.rect(left, y, pageWidth, baseRowHeight).stroke();
    doc.fontSize(8).font("Helvetica-Bold");
    headers.forEach((h, i) => {
      doc.text(h, x + 2, y + 6, { width: colWidths[i] - 4, align: "center" });
      x += colWidths[i];
    });
    y += baseRowHeight;

    const items = dto.items.length > 0 ? dto.items : [
      { description: "-", hsnSac: "-", quantity: 0, unit: "-", rate: 0, taxableAmount: 0, cgstRate: 0, sgstRate: 0, igstRate: 0 },
    ];

    doc.font("Helvetica").fontSize(8);
    items.forEach((item, idx) => {
      x = left;
      const descWidth = colWidths[1] - 4;
      const descHeight = doc.heightOfString(String(item.description || "-"), { width: descWidth });
      const rowHeight = Math.max(baseRowHeight, descHeight + 12);
      doc.rect(left, y, pageWidth, rowHeight).stroke();
      const taxable = Number(item.taxableAmount || 0);
      const cgstAmt = Number(item.cgstAmount ?? taxable * (Number(item.cgstRate || 0) / 100));
      const sgstAmt = Number(item.sgstAmount ?? taxable * (Number(item.sgstRate || 0) / 100));
      const igstAmt = Number(item.igstAmount ?? taxable * (Number(item.igstRate || 0) / 100));
      const total = Number(item.totalAmount ?? (taxable + cgstAmt + sgstAmt + igstAmt));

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

    const amountBlockHeight = dto.amountInWords ? 22 : 0;
    const totalsHeight = Math.max(50, dto.totals.length * 16 + 12) + amountBlockHeight + (dto.amountInWords ? 6 : 0);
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
    if (dto.amountInWords) {
      const amountBlockY = y + totalsHeight - amountBlockHeight - 6;
      doc.rect(left + 6, amountBlockY, pageWidth - 12, amountBlockHeight).stroke();
      doc.fontSize(9).font("Helvetica-Bold").text("Amount in Words:", left + 12, amountBlockY + 6);
      doc.font("Helvetica").text(dto.amountInWords, left + 120, amountBlockY + 6, { width: pageWidth - 132 });
    }
    y += totalsHeight + 12;

    if (dto.notes && dto.notes.length > 0) {
      doc.fontSize(8).font("Helvetica");
      doc.text("Terms & Conditions:", left, y);
      dto.notes.forEach((note, idx) => {
        doc.text(`${idx + 1}. ${note}`, left, y + 12 + idx * 12);
      });
      y += 12 + dto.notes.length * 12 + 14;
    }

    if (dto.preparedBy || dto.checkedBy) {
      const preparedBy = dto.preparedBy || "-";
      const checkedBy = dto.checkedBy || "-";
      const boxHeight = 80;
      const gap = 10;
      const boxWidth = (pageWidth - gap) / 2;
      doc.rect(left, y, boxWidth, boxHeight).stroke();
      doc.rect(left + boxWidth + gap, y, boxWidth, boxHeight).stroke();
      doc.fontSize(9).font("Helvetica-Bold").text("Prepared By", left + 8, y + 8);
      doc.font("Helvetica").text(preparedBy, left + 8, y + 26, { width: boxWidth - 16 });
      doc.font("Helvetica-Bold").text("Checked By", left + boxWidth + gap + 8, y + 8);
      doc.font("Helvetica").text(checkedBy, left + boxWidth + gap + 8, y + 26, { width: boxWidth - 16 });
      y += boxHeight + 16;
    }

    if (dto.extraTables && dto.extraTables.length > 0) {
      const rowHeight = baseRowHeight;
      doc.addPage();
      y = doc.page.margins.top;
      dto.extraTables.forEach((table) => {
        if (table.title) {
          doc.fontSize(9).font("Helvetica-Bold").text(table.title, left, y, { width: pageWidth, align: "center" });
          y += 14;
        }
        const widths = table.columnWidths || Array.from({ length: table.columns.length }, () => Math.floor(pageWidth / table.columns.length));
        const aligns = table.columnAligns || Array.from({ length: table.columns.length }, (_, i) => i === 1 ? "left" : "center");

        x = left;
        doc.rect(left, y, pageWidth, rowHeight).stroke();
        doc.fontSize(8).font("Helvetica-Bold");
        table.columns.forEach((h, i) => {
          doc.text(h, x + 2, y + 6, {
            width: widths[i] - 4,
            align: (aligns[i] as any) || "center",
          });
          x += widths[i];
        });
        y += rowHeight;

        doc.font("Helvetica").fontSize(8);
        table.rows.forEach((rowVals) => {
          x = left;
          doc.rect(left, y, pageWidth, rowHeight).stroke();
          rowVals.forEach((val, i) => {
            doc.text(val, x + 2, y + 6, {
              width: widths[i] - 4,
              align: (aligns[i] as any) || (i === 1 ? "left" : "center"),
            });
            x += widths[i];
          });
          y += rowHeight;
        });
        y += 10;
      });
    }
  };

  for (let idx = 0; idx < copyLabels.length; idx += 1) {
    if (idx > 0) doc.addPage();
    await renderPage(copyLabels[idx]);
  }

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
