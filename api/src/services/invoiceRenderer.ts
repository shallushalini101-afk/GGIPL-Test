import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import path from "path";
import fs from "fs";
import { InvoicePrintDTO } from "./invoiceAssembler";

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function renderInvoicePdf(dto: InvoicePrintDTO) {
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

  const text = (val: string | number | null | undefined, fallback = "") =>
    String(val ?? "").trim() || fallback;

  const company = dto.company;
  const account = dto.account;

  const companyName = text(company?.companyName);
  const legalName = text(company?.legalName);
  const address = text(company?.address);
  const city = text(company?.invoiceCity);
  const pincode = text(company?.pincode);
  const state = text(company?.state);
  const stateCode = text(company?.invoiceStateCode);
  const gstin = text(company?.gstin);
  const pan = text(company?.pan);
  const phone = text(Array.isArray(company?.invoicePhone) ? company.invoicePhone.join(", ") : company?.invoicePhone);
  const email = text(company?.invoiceEmail);
  const gstRange = text(company?.gstRange);
  const gstDivision = text(company?.gstDivision);
  const gstCommissionerate = text(company?.gstCommissionerate);

  const invoiceNo = text(dto.invoiceNumber);
  const invoiceDate = text(dto.invoiceDate);
  const poNo = text(dto.poNumber);
  const poDate = text(dto.poDate);

  const buyerName = text(account?.companyName);
  const buyerAddress = text(account?.address);
  const buyerCity = text(account?.city);
  const buyerState = text(account?.state);
  const buyerStateCode = text(account?.stateCode);
  const buyerPincode = text(account?.pincode);
  const buyerGstin = text(account?.gstNumber);
  const buyerAddressFull = buyerAddress.includes(buyerCity)
    ? buyerAddress
    : `${buyerAddress}${buyerCity ? ", " + buyerCity : ""}${buyerPincode ? " - " + buyerPincode : ""}`;

  const irnNumber = text(dto.irn?.irnNumber);
  const signedQr = text(dto.irn?.signedQr);

  doc.lineWidth(1).rect(left, y, pageWidth, 30).stroke();
  doc.fontSize(12).font("Helvetica-Bold").text("SERVICE INVOICE", left, y + 8, { width: pageWidth, align: "center" });
  doc.fontSize(8).font("Helvetica").text("ORIGINAL COPY", left, y + 10, { width: pageWidth - 5, align: "right" });
  y += 38;

  const subtitle = "(Service Tax Invoice under Rule 54 & Section 31 of GST - 2017)";
  doc.fontSize(9).font("Helvetica-Bold").text(subtitle, left, y, { width: pageWidth, align: "center" });
  y += advance(subtitle, 9);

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

  const companyLine = address; // Source strictly from the address precisely as in settings
  doc.fontSize(9).font("Helvetica").text(companyLine, left, y, { width: pageWidth, align: "center" });
  y += advance(companyLine, 9);
  const contactLine = `Phone: ${phone}. Email: ${email}.`;
  doc.text(contactLine, left, y, { width: pageWidth, align: "center" });
  y += advance(contactLine, 9);

  doc.lineWidth(1).rect(left, y, pageWidth, 20).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("e-Service Invoice details", left, y + 5, { width: pageWidth, align: "center" });
  y += 25;

  const irnBoxHeight = 84;
  doc.rect(left, y, pageWidth, irnBoxHeight).stroke();
  const irnTextStart = y + 20;
  doc.fontSize(9).font("Helvetica")
    .text(`Ack No : ${dto.irn?.ackNumber || ""}`, left + 8, irnTextStart)
    .text(`Ack Date : ${dto.irn?.ackDate || ""}`, left + 8, irnTextStart + 16)
    .text(`IRN No : ${irnNumber}`, left + 8, irnTextStart + 32, { width: pageWidth - 120 });
  const qrDataUrl = await QRCode.toDataURL(signedQr);
  const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
  const qrBuffer = Buffer.from(base64, "base64");
  doc.image(qrBuffer, left + pageWidth - 80, y + 8, { width: 68, height: 68 });
  y += irnBoxHeight + 6;

  const infoBoxHeight = 78;
  doc.rect(left, y, pageWidth, infoBoxHeight).stroke();
  const mid = left + pageWidth / 2;
  doc.fontSize(9)
    .text(`GSTIN No : ${gstin}`, left + 8, y + 8)
    .text(`PAN No : ${pan}`, left + 8, y + 24)
    .text(`Invoice No : ${invoiceNo}`, left + 8, y + 40)
    .text(`P.O. No : ${poNo}`, left + 8, y + 56);
  doc.text(`Range : ${gstRange}`, mid, y + 8)
    .text(`Division : ${gstDivision}`, mid, y + 24)
    .text(`Commissionerate : ${gstCommissionerate}`, mid, y + 40, { width: pageWidth / 2 - 12 })
    .text(`Date : ${invoiceDate}`, mid, y + 58);
  doc.text(`P.O. Date : ${poDate}`, mid, y + 70 - 12);
  y += infoBoxHeight;

  // DYNAMIC BUYER/CONSIGNEE BLOCKS
  const boxInnerMargin = 8;
  const boxWidth = pageWidth / 2;
  const startY = y;

  const drawAddressBlock = (title: string, xPos: number) => {
    let currY = startY + 6;
    doc.fontSize(9).font("Helvetica-Bold").text(title, xPos + boxInnerMargin, currY);
    currY += 14;
    doc.font("Helvetica")
      .text(`Name : ${buyerName}`, xPos + boxInnerMargin, currY);
    currY += advance(`Name : ${buyerName}`, 9, boxWidth - 16);
    doc.text(`Address : ${buyerAddressFull}`, xPos + boxInnerMargin, currY, { width: boxWidth - 16 });
    currY += advance(`Address : ${buyerAddressFull}`, 9, boxWidth - 16);
    doc.text(`State : ${buyerState}`, xPos + boxInnerMargin, currY);
    currY += 12;
    doc.text(`State Code : ${buyerStateCode}`, xPos + boxInnerMargin, currY);
    currY += 12;
    doc.text(`GSTIN No : ${buyerGstin}`, xPos + boxInnerMargin, currY);
    currY += 14;
    return currY - startY;
  };

  const h1 = drawAddressBlock("Details of Buyer (Bill To)", left);
  const h2 = drawAddressBlock("Details of Consignee (Ship to)", left + boxWidth);
  const finalBoxHeight = Math.max(h1, h2, 80); // Ensure a minimum height for aesthetics

  doc.rect(left, startY, boxWidth, finalBoxHeight).stroke();
  doc.rect(left + boxWidth, startY, boxWidth, finalBoxHeight).stroke();
  y = startY + finalBoxHeight + 10;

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

  doc.font("Helvetica").fontSize(8);
  const items = dto.items || [];
  const tableTopY = y;

  // Pin footer to bottom
  const FOOTER_RESERVED = 220;
  const targetTableEndY = doc.page.height - doc.page.margins.bottom - FOOTER_RESERVED;

  items.forEach((item, idx) => {
    x = left;
    const descHeight = doc.heightOfString(item.description, { width: colWidths[1] - 4 });
    const rowHeight = Math.max(20, descHeight + 10);

    if (y + rowHeight > targetTableEndY - 20) {
      doc.rect(left, tableTopY, pageWidth, y - tableTopY).stroke();
      doc.addPage();
      y = doc.page.margins.top + 100;
    }

    doc.rect(left, y, pageWidth, rowHeight).stroke();
    const taxable = Number(item.amount || 0);
    const cgstAmt = taxable * (Number(item.cgstRate || 0) / 100);
    const sgstAmt = taxable * (Number(item.sgstRate || 0) / 100);
    const total = taxable + cgstAmt + sgstAmt;

    const row = [String(idx + 1), item.description, item.hsnSac, String(item.quantity), "Nos", rupee(Number(item.rate)), rupee(taxable), String(item.cgstRate || 0), rupee(cgstAmt), String(item.sgstRate || 0), rupee(sgstAmt), rupee(total)];

    row.forEach((val, i) => {
      doc.text(val, x + 2, y + 6, { width: colWidths[i] - 4, align: i === 1 ? "left" : "center" });
      x += colWidths[i];
    });
    y += rowHeight;
  });

  // AUTO-EXTEND TABLE Vertically
  if (y < targetTableEndY) {
    doc.rect(left, y, pageWidth, targetTableEndY - y).stroke();
    let cx = left;
    colWidths.forEach((w, i) => {
      if (i > 0) doc.moveTo(cx, y).lineTo(cx, targetTableEndY).stroke();
      cx += w;
    });
    y = targetTableEndY;
  }

  const totalsHeight = 96;
  doc.rect(left, y, pageWidth, totalsHeight).stroke();
  doc.fontSize(9);
  const totalTaxable = items.reduce((sum, i) => sum + Number(i.amount || 0), 0);
  const totalCgst = items.reduce((sum, i) => sum + Number(i.amount || 0) * (Number(i.cgstRate || 0) / 100), 0);
  const totalSgst = items.reduce((sum, i) => sum + Number(i.amount || 0) * (Number(i.sgstRate || 0) / 100), 0);
  const grandTotal = totalTaxable + totalCgst + totalSgst;

  doc.text(`Taxable Value`, left + pageWidth - 180, y + 8);
  doc.text(rupee(totalTaxable), left + pageWidth - 70, y + 8, { align: "right", width: 60 });
  doc.text(`CGST Total`, left + pageWidth - 180, y + 24);
  doc.text(rupee(totalCgst), left + pageWidth - 70, y + 24, { align: "right", width: 60 });
  doc.text(`SGST Total`, left + pageWidth - 180, y + 40);
  doc.text(rupee(totalSgst), left + pageWidth - 70, y + 40, { align: "right", width: 60 });
  doc.font("Helvetica-Bold").text(`Invoice Total`, left + pageWidth - 180, y + 58);
  doc.text(rupee(grandTotal), left + pageWidth - 70, y + 58, { align: "right", width: 60 });

  const amountBlockHeight = 18;
  const amountBlockY = y + totalsHeight - amountBlockHeight - 6;
  doc.rect(left + 6, amountBlockY, pageWidth - 12, amountBlockHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Amount in Words:", left + 12, amountBlockY + 4);
  doc.font("Helvetica").text(dummyText(grandTotal), left + 120, amountBlockY + 4, { width: pageWidth - 132 });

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

function dummyText(total: number) {
  const num = Math.round(Number(total || 0));
  return `${num.toLocaleString("en-IN")} only.`;
}
