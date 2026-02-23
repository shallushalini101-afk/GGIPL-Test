import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import path from "path";
import fs from "fs";
import { TravelInvoicePrintDTO } from "./travelInvoiceAssembler";

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function renderTravelInvoicePdf(dto: TravelInvoicePrintDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 30 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;
  let y = doc.page.margins.top;

  // Copyright header removed as per requirements
  y += 10;

  // LOGO
  const logoPath = [
    path.join(process.cwd(), "assets", "gg-logo.png"),
    path.join(process.cwd(), "api", "assets", "gg-logo.png"),
    path.join(__dirname, "..", "..", "assets", "gg-logo.png"),
  ].find(p => fs.existsSync(p)) || "";

  // HEADER: Centered Logo
  const headerY = y;
  if (logoPath) {
    const logow = 140;
    doc.image(logoPath, left + (pageWidth - logow) / 2, headerY, { width: logow });
  }
  doc.fillColor("black");
  y = headerY + 45;

  const addrLine = `${dto.company.address}, ${dto.company.city} - ${dto.company.pincode}.`;
  doc.fontSize(9).font("Helvetica").text(addrLine, left, y, { width: pageWidth, align: "center" });
  y += doc.heightOfString(addrLine, { width: pageWidth }) + 4;
  const contactLine = `Phone No: ${dto.company.phone}. E-mail: ${dto.company.email}.`;
  doc.text(contactLine, left, y, { width: pageWidth, align: "center" });
  y += doc.heightOfString(contactLine, { width: pageWidth }) + 8;

  doc.fontSize(10).font("Helvetica-Bold").text("e-Service Invoice details", left, y, { width: pageWidth, align: "center", underline: true });
  doc.font("Helvetica");
  y += 22;

  const irnHeight = 78;
  doc.rect(left, y, pageWidth, irnHeight).stroke();
  const irnTextStart = y + 16;
  doc.fontSize(9)
    .text(`Ack No : ${dto.irn?.ackNo || ""}`, left + 8, irnTextStart)
    .text(`Ack Date : ${dto.irn?.ackDate || ""}`, left + 8, irnTextStart + 16)
    .text(`IRN No : ${dto.irn?.irnNumber || ""}`, left + 8, irnTextStart + 32, { width: pageWidth - 120 });

  if (dto.irn?.irnNumber) {
    const qrDataUrl = await QRCode.toDataURL(dto.irn.irnNumber);
    const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
    const qrBuffer = Buffer.from(base64, "base64");
    doc.image(qrBuffer, left + pageWidth - 74, y + 8, { width: 60, height: 60 });
  }
  y += irnHeight + 10;

  const infoHeight = 90;
  doc.rect(left, y, pageWidth, infoHeight).stroke();
  const mid = left + pageWidth / 2;
  doc.fontSize(9)
    .text(`GSTIN No : ${dto.company.gstin}`, left + 8, y + 8)
    .text(`PAN No : ${dto.company.pan}`, left + 8, y + 24)
    .text(`Invoice No : ${dto.trNumber}`, left + 8, y + 40)
    .text(`P.O. No : ${dto.poNumber}`, left + 8, y + 56);
  doc.text(`Date : ${dto.invoiceDate}`, mid, y + 8)
    .text(`P.O. Date : -`, mid, y + 24)
    .text(`Range : ${dto.company.gstRange}`, mid, y + 40, { width: pageWidth / 2 - 16 })
    .text(`Division : ${dto.company.gstDivision}`, mid, y + 56, { width: pageWidth / 2 - 16 })
    .text(`Commissionerate : ${dto.company.gstCommissionerate}`, mid, y + 72, { width: pageWidth / 2 - 16 });
  y += infoHeight + 10;

  const buyerHeight = 112;
  doc.rect(left, y, pageWidth / 2, buyerHeight).stroke();
  doc.rect(left + pageWidth / 2, y, pageWidth / 2, buyerHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Details of Buyer (Bill To)", left + 8, y + 6);
  doc.fontSize(9).font("Helvetica-Bold").text("Details of Consignee (Ship to)", left + pageWidth / 2 + 8, y + 6);
  doc.font("Helvetica")
    .text(`Name : ${dto.account.companyName}`, left + 8, y + 22)
    .text(`Address : ${dto.account.address}`, left + 8, y + 38, { width: pageWidth / 2 - 16 })
    .text(`State : ${dto.account.state}`, left + 8, y + 68)
    .text(`State Code : ${dto.account.stateCode}`, left + 8, y + 82)
    .text(`GSTIN No : ${dto.account.gstNumber}`, left + 8, y + 96);

  doc.font("Helvetica")
    .text(`Name : ${dto.account.companyName}`, left + pageWidth / 2 + 8, y + 22)
    .text(`Address : ${dto.account.address}`, left + pageWidth / 2 + 8, y + 38, { width: pageWidth / 2 - 16 })
    .text(`State : ${dto.account.state}`, left + pageWidth / 2 + 8, y + 68)
    .text(`State Code : ${dto.account.stateCode}`, left + pageWidth / 2 + 8, y + 82)
    .text(`GSTIN No : ${dto.account.gstNumber}`, left + pageWidth / 2 + 8, y + 96);
  y += buyerHeight + 10;

  // Main service table (summary)
  const headers = ["Sl No.", "Item Description", "HSN/SAC", "Qty", "Unit", "Price", "Taxable", "CGST %", "CGST Amt", "SGST %", "SGST Amt", "Total"];
  const widths = [26, 140, 50, 26, 28, 46, 54, 30, 44, 30, 44, 48];
  const rowH = 24;
  let x = left;
  const tableTopY = y;

  const FOOTER_RESERVED = 220;
  const targetTableEndY = doc.page.height - doc.page.margins.bottom - FOOTER_RESERVED;

  doc.rect(left, y, pageWidth, rowH).stroke();
  doc.fontSize(8).font("Helvetica-Bold");
  headers.forEach((h, i) => {
    doc.text(h, x + 2, y + 6, { width: widths[i] - 4, align: "center" });
    x += widths[i];
  });
  y += rowH;

  const taxableWithHandling = Number((Number(dto.subtotal || 0) + Number(dto.handlingDiscountAmount || 0)).toFixed(2));
  const cgstRate = taxableWithHandling ? (dto.cgst / taxableWithHandling) * 100 : 0;
  const sgstRate = taxableWithHandling ? (dto.sgst / taxableWithHandling) * 100 : 0;
  const row = ["1", "Travel Service Location", "998719", "1.00", "NOS", rupee(taxableWithHandling), rupee(taxableWithHandling), cgstRate.toFixed(0), rupee(dto.cgst), sgstRate.toFixed(0), rupee(dto.sgst), rupee(dto.total)];

  x = left;
  doc.font("Helvetica").fontSize(8);
  doc.rect(left, y, pageWidth, rowH).stroke();
  row.forEach((val, i) => {
    doc.text(val, x + 2, y + 6, { width: widths[i] - 4, align: i === 1 ? "left" : "center" });
    x += widths[i];
  });
  y += rowH;

  // AUTO-EXTEND TABLE Vertically
  if (y < targetTableEndY) {
    doc.rect(left, y, pageWidth, targetTableEndY - y).stroke();
    let cx = left;
    widths.forEach((w, i) => {
      if (i > 0) doc.moveTo(cx, y).lineTo(cx, targetTableEndY).stroke();
      cx += w;
    });
    y = targetTableEndY;
  }

  const totalsHeight = 96;
  doc.rect(left, y, pageWidth, totalsHeight).stroke();
  doc.fontSize(9);

  doc.text(`Taxable Value`, left + pageWidth - 180, y + 8);
  doc.text(rupee(taxableWithHandling), left + pageWidth - 70, y + 8, { align: "right", width: 60 });
  doc.text(`CGST Total`, left + pageWidth - 180, y + 24);
  doc.text(rupee(dto.cgst), left + pageWidth - 70, y + 24, { align: "right", width: 60 });
  doc.text(`SGST Total`, left + pageWidth - 180, y + 40);
  doc.text(rupee(dto.sgst), left + pageWidth - 70, y + 40, { align: "right", width: 60 });
  doc.font("Helvetica-Bold").text(`Invoice Total`, left + pageWidth - 180, y + 58);
  doc.text(rupee(dto.total), left + pageWidth - 70, y + 58, { align: "right", width: 60 });

  const amountBlockHeight = 18;
  const amountBlockY = y + totalsHeight - amountBlockHeight - 6;
  doc.rect(left + 6, amountBlockY, pageWidth - 12, amountBlockHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Amount in Words:", left + 12, amountBlockY + 4);
  const num = Math.round(Number(dto.total || 0));
  const amountWords = `${num.toLocaleString("en-IN")} only.`;
  doc.font("Helvetica").text(amountWords, left + 120, amountBlockY + 4, { width: pageWidth - 132 });

  y += totalsHeight + 14;

  const footerY = doc.page.height - doc.page.margins.bottom - 100;
  doc.rect(left, footerY, pageWidth, 100).stroke();

  doc.fontSize(8).font("Helvetica-Bold").text("Terms & Conditions:", left + 5, footerY + 5);
  doc.font("Helvetica");
  doc.text("1. All disputes subject to Bangalore Jurisdiction only.", left + 5, footerY + 18);
  doc.text("2. No claim for damage of goods will be considered unless made within 24 hours.", left + 5, footerY + 30);
  doc.text("3. Interest @24% per annum will be charged if not paid on due date.", left + 5, footerY + 42);

  const sigX = left + pageWidth / 2;
  doc.text("Prepared by", sigX + 20, footerY + 60);
  doc.text("Checked by", sigX + 100, footerY + 60);
  doc.text("For GG Instruments Pvt Ltd", sigX, footerY + 5, { width: pageWidth / 2 - 5, align: "right" });
  doc.text("Authorised Signatory", sigX, footerY + 80, { width: pageWidth / 2 - 5, align: "right" });

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
