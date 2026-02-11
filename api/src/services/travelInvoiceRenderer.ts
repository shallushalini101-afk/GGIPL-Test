import PDFDocument from "pdfkit";
import QRCode from "qrcode";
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

  doc.fontSize(10).text("Copyright © 2026 G G Instruments Private Limited", left, y, { width: pageWidth, align: "center" });
  y += 18;
  doc.fontSize(16).fillColor("#C20000").text("GG Instruments Pvt Ltd", left, y, { width: pageWidth, align: "center" });
  doc.fillColor("black");
  y += 18;
  const addrLine = `${dto.company.address}, ${dto.company.city} - ${dto.company.pincode}.`;
  doc.fontSize(9).text(addrLine, left, y, { width: pageWidth, align: "center" });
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
    .text(`Ack No : ${dto.irn.ackNo}`, left + 8, irnTextStart)
    .text(`Ack Date : ${dto.irn.ackDate}`, left + 8, irnTextStart + 16)
    .text(`IRN No : ${dto.irn.irnNo}`, left + 8, irnTextStart + 32, { width: pageWidth - 120 });
  const qrDataUrl = await QRCode.toDataURL(dto.irn.irnNo);
  const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
  const qrBuffer = Buffer.from(base64, "base64");
  doc.image(qrBuffer, left + pageWidth - 74, y + 8, { width: 60, height: 60 });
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
  doc.rect(left, y, pageWidth, rowH).stroke();
  doc.fontSize(8).font("Helvetica-Bold");
  headers.forEach((h, i) => {
    doc.text(h, x + 2, y + 6, { width: widths[i] - 4, align: "center" });
    x += widths[i];
  });
  y += rowH;

  const cgstRate = dto.subtotal ? (dto.cgst / dto.subtotal) * 100 : 0;
  const sgstRate = dto.subtotal ? (dto.sgst / dto.subtotal) * 100 : 0;
  const row = [
    "1",
    "Travel Service Location",
    "998719",
    "1.00",
    "NOS",
    rupee(dto.subtotal),
    rupee(dto.subtotal),
    cgstRate.toFixed(0),
    rupee(dto.cgst),
    sgstRate.toFixed(0),
    rupee(dto.sgst),
    rupee(dto.total),
  ];
  x = left;
  doc.font("Helvetica").fontSize(8);
  doc.rect(left, y, pageWidth, rowH).stroke();
  row.forEach((val, i) => {
    doc.text(val, x + 2, y + 6, { width: widths[i] - 4, align: i === 1 ? "left" : "center" });
    x += widths[i];
  });
  y += rowH + 12;

  const amountBlockHeight = 20;
  doc.rect(left, y, pageWidth, amountBlockHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Amount in Words:", left + 8, y + 6);
  doc.font("Helvetica").text(`${rupee(dto.total)} Only`, left + 120, y + 6, { width: pageWidth - 128 });
  y += amountBlockHeight + 12;
  const termsHeight = 70;
  doc.rect(left, y, pageWidth, termsHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Terms & Conditions:", left + 8, y + 8);
  doc.font("Helvetica")
    .text("1. All disputes subject to Bangalore Jurisdiction only.", left + 8, y + 24)
    .text("2. Interest @ 24% per annum will be charged if not paid on due date.", left + 8, y + 38);
  doc.font("Helvetica-Bold").text("For GG Instruments Pvt Ltd", left + pageWidth - 220, y + 12);
  doc.font("Helvetica").text("Authorised Signatory", left + pageWidth - 190, y + 44);
  y += termsHeight + 18;

  const signBlockHeight = 64;
  const signBlockGap = 10;
  const halfWidth = (pageWidth - signBlockGap) / 2;
  doc.rect(left, y, halfWidth, signBlockHeight).stroke();
  doc.rect(left + halfWidth + signBlockGap, y, halfWidth, signBlockHeight).stroke();
  doc.fontSize(9).font("Helvetica-Bold").text("Prepared By", left + 8, y + 8);
  doc.fontSize(9).font("Helvetica-Bold").text("Checked By", left + halfWidth + signBlockGap + 8, y + 8);
  doc.font("Helvetica").text("GG Instruments Pvt Ltd", left + 8, y + 26);
  doc.font("Helvetica").text("GG Instruments Pvt Ltd", left + halfWidth + signBlockGap + 8, y + 26);
  y += signBlockHeight + 18;

  // Travel expense details table
  doc.fontSize(9).font("Helvetica-Bold").text(`Details for invoice no. ${dto.trNumber} dated ${dto.invoiceDate}`, left, y, { width: pageWidth, align: "center" });
  y += 12;
  doc.font("Helvetica").text(`Employee: ${dto.employeeName}`, left, y, { width: pageWidth, align: "center" });
  y += 16;

  const expHeaders = ["From - To Date", "Description", "Travel by", "Receipt no", "Amount"];
  const expBaseWidths = [110, 210, 80, 80, 90];
  const expTotal = expBaseWidths.reduce((sum, w) => sum + w, 0);
  const expWidths = expBaseWidths.map((w) => (w / expTotal) * pageWidth);
  const expX = expWidths.reduce<number[]>((acc, w, idx) => {
    if (idx === 0) return [left];
    acc.push(acc[idx - 1] + expWidths[idx - 1]);
    return acc;
  }, []);
  const expTableWidth = expWidths.reduce((sum, w) => sum + w, 0);
  x = left;
  doc.rect(left, y, expTableWidth, rowH).stroke();
  doc.fontSize(8).font("Helvetica-Bold");
  expHeaders.forEach((h, i) => {
    doc.text(h, x + 2, y + 6, { width: expWidths[i] - 4, align: "center" });
    x += expWidths[i];
  });
  y += rowH;

  doc.font("Helvetica").fontSize(8);
  dto.items.forEach((it) => {
    x = left;
    const rowVals = [
      `${it.fromDate} - ${it.toDate}`,
      it.description,
      it.category,
      it.receiptNumber,
      rupee(it.amount),
    ];
    const rowHeight =
      Math.max(
        ...rowVals.map((val, i) => doc.heightOfString(String(val ?? ""), { width: expWidths[i] - 4 }))
      ) + 10;
    doc.rect(left, y, expTableWidth, rowHeight).stroke();
    rowVals.forEach((val, i) => {
      doc.text(String(val ?? ""), x + 2, y + 5, { width: expWidths[i] - 4, align: i === 1 ? "left" : "center" });
      x += expWidths[i];
    });
    y += rowHeight;
  });
  const totalRowHeight = rowH;
  doc.rect(left, y, expTableWidth, totalRowHeight).stroke();
  doc.font("Helvetica-Bold");
  const receiptColX = expX[3];
  const amountColX = expX[4];
  doc.text("Total Expenses", receiptColX + 2, y + 6, { width: expWidths[3] - 4, align: "right" });
  doc.text(rupee(dto.subtotal), amountColX + 2, y + 6, { width: expWidths[4] - 4, align: "right" });

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
