import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import path from "path";
import fs from "fs";
import { CreditNotePrintDTO } from "./creditNoteAssembler";

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export async function renderCreditNotePdf(dto: CreditNotePrintDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 30 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;
  let y = doc.page.margins.top;

  const text = (val: string | number | null | undefined, fallback = "") =>
    String(val ?? "").trim() || fallback;

  const companyName = text(dto.company?.companyName);
  const address = text(dto.company?.address);
  const city = text(dto.company?.invoiceCity);
  const pincode = text(dto.company?.pincode);
  const gstin = text(dto.company?.gstin);
  const pan = text(dto.company?.pan);
  const creditNoteNo = text(dto.creditNoteNumber);
  const creditNoteDate = text(dto.creditNoteDate);
  const poNumber = text(dto.poNumber);
  const poDate = text(dto.poDate);
  const creditIrn = text(dto.irn?.irnNumber);
  const signedQr = text(dto.irn?.signedQr);

  doc.fontSize(14).font("Helvetica-Bold").text("CREDIT NOTE", left, y, { width: pageWidth, align: "center" });
  y += 18;

  // LOGO
  const logoPath = [
    path.join(process.cwd(), "assets", "gg-logo.png"),
    path.join(process.cwd(), "api", "assets", "gg-logo.png"),
    path.join(__dirname, "..", "..", "assets", "gg-logo.png"),
  ].find(p => fs.existsSync(p)) || "";

  // HEADER: Logo Only (Centered)
  const headerY = y;
  if (logoPath) {
    doc.image(logoPath, left + pageWidth / 2 - 25, headerY, { width: 50 });
  }
  // Company name text removed
  doc.fillColor("black");
  y = headerY + 60;

  const addressLine = `${address}${city ? ", " + city : ""}${pincode ? " - " + pincode : ""}`;
  doc.fontSize(9).font("Helvetica").text(addressLine, left, y, { width: pageWidth, align: "center" });
  y += 20;

  const infoHeight = 68;
  doc.rect(left, y, pageWidth, infoHeight).stroke();
  const mid = left + pageWidth / 2;
  doc.fontSize(9)
    .text(`Credit Note No : ${creditNoteNo}`, left + 8, y + 8)
    .text(`Date : ${creditNoteDate}`, left + 8, y + 24)
    .text(`PO No : ${poNumber}`, left + 8, y + 40);
  doc.text(`PO Date : ${poDate}`, mid, y + 8, { width: pageWidth / 2 - 16 })
    .text(`GSTIN : ${gstin}`, mid, y + 24)
    .text(`PAN : ${pan}`, mid, y + 40);
  y += infoHeight + 10;

  const headers = ["Sl No", "Description", "HSN/SAC", "Qty", "Rate", "Taxable", "CGST %", "SGST %"];
  const widths = [32, 200, 60, 32, 50, 60, 55, 55];
  const rowH = 22;
  let x = left;
  doc.rect(left, y, pageWidth, rowH).stroke();
  doc.fontSize(8).font("Helvetica-Bold");
  headers.forEach((h, i) => {
    doc.text(h, x + 2, y + 6, { width: widths[i] - 4, align: "center" });
    x += widths[i];
  });
  y += rowH;

  doc.font("Helvetica").fontSize(8);
  const items = dto.items || [];

  items.forEach((item, idx) => {
    x = left;
    doc.rect(left, y, pageWidth, rowH).stroke();
    const row = [
      String(idx + 1),
      item.description,
      item.hsnSac,
      String(item.quantity),
      rupee(item.rate),
      rupee(item.amount),
      String(item.cgstRate || 0),
      String(item.sgstRate || 0),
    ];
    row.forEach((val, i) => {
      doc.text(val, x + 2, y + 6, { width: widths[i] - 4, align: i === 1 ? "left" : "center" });
      x += widths[i];
    });
    y += rowH;
  });

  const totalsHeight = 70;
  doc.rect(left, y, pageWidth, totalsHeight).stroke();
  doc.fontSize(9);
  doc.text("Taxable Value", left + pageWidth - 180, y + 8);
  doc.text(rupee(dto.taxableAmount), left + pageWidth - 70, y + 8, { align: "right", width: 60 });
  doc.text("Adjusted Taxable", left + pageWidth - 180, y + 24);
  doc.text(rupee(dto.adjustedTaxableAmount), left + pageWidth - 70, y + 24, { align: "right", width: 60 });
  doc.text("Remaining Taxable", left + pageWidth - 180, y + 40);
  doc.text(rupee(dto.remainingTaxableAmount), left + pageWidth - 70, y + 40, { align: "right", width: 60 });
  doc.font("Helvetica-Bold").text("Credit Note Total", left + pageWidth - 180, y + 56);
  doc.text(rupee(dto.total), left + pageWidth - 70, y + 56, { align: "right", width: 60 });
  y += totalsHeight + 6;

  const gstHeight = 64;
  doc.rect(left, y, pageWidth, gstHeight).stroke();
  doc.fontSize(9);
  doc.text("CGST", left + pageWidth - 180, y + 8);
  doc.text(rupee(dto.cgst), left + pageWidth - 70, y + 8, { align: "right", width: 60 });
  doc.text("Adjusted CGST", left + pageWidth - 180, y + 24);
  doc.text(rupee(dto.adjustedCgst), left + pageWidth - 70, y + 24, { align: "right", width: 60 });
  doc.text("Remaining CGST", left + pageWidth - 180, y + 40);
  doc.text(rupee(dto.remainingCgst), left + pageWidth - 70, y + 40, { align: "right", width: 60 });
  doc.text("SGST", left + pageWidth - 180, y + 56);
  doc.text(rupee(dto.sgst), left + pageWidth - 70, y + 56, { align: "right", width: 60 });
  y += gstHeight + 6;

  const gst2Height = 42;
  doc.rect(left, y, pageWidth, gst2Height).stroke();
  doc.fontSize(9);
  doc.text("Adjusted SGST", left + pageWidth - 180, y + 8);
  doc.text(rupee(dto.adjustedSgst), left + pageWidth - 70, y + 8, { align: "right", width: 60 });
  doc.text("Remaining SGST", left + pageWidth - 180, y + 24);
  doc.text(rupee(dto.remainingSgst), left + pageWidth - 70, y + 24, { align: "right", width: 60 });
  y += gst2Height + 10;

  const irnBoxHeight = 70;
  doc.rect(left, y, pageWidth, irnBoxHeight).stroke();
  doc.fontSize(9).text(`Credit Note IRN : ${creditIrn}`, left + 8, y + 8, { width: pageWidth - 90 });
  doc.fontSize(9).text(`Signed QR : ${signedQr}`, left + 8, y + 28, { width: pageWidth - 90 });
  if (signedQr) {
    const qrDataUrl = await QRCode.toDataURL(signedQr);
    const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
    const qrBuffer = Buffer.from(base64, "base64");
    doc.image(qrBuffer, left + pageWidth - 70, y + 8, { width: 54, height: 54 });
  }
  y += irnBoxHeight + 10;

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
