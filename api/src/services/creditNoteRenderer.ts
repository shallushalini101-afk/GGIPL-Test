import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { CreditNotePrintDTO } from "./creditNoteAssembler";

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const dummy = {
  companyName: "GGIPL",
  address: "Line 1",
  city: "Mumbai",
  pincode: "400001",
  gstin: "27ABCDE1234F1Z5",
  pan: "ABCDE1234F",
  creditNoteNo: "CN-2020-0001",
  creditNoteDate: "2020-01-01",
  invoiceNo: "INV-2020-0002",
  invoiceIrn: "-",
  creditIrn: "-",
  signedQr: "SIGNED-QR-CN-DUMMY",
  reason: "Test",
};

export async function renderCreditNotePdf(dto: CreditNotePrintDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 30 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const left = doc.page.margins.left;
  let y = doc.page.margins.top;

  doc.fontSize(14).font("Helvetica-Bold").text("CREDIT NOTE", left, y, { width: pageWidth, align: "center" });
  y += 18;

  const text = (val: string | number | null | undefined, fallback: string) =>
    String(val ?? "").trim() || fallback;

  const companyName = text(dto.company?.companyName, dummy.companyName);
  const address = text(dto.company?.address, dummy.address);
  const city = text(dto.company?.invoiceCity, dummy.city);
  const pincode = text(dto.company?.pincode, dummy.pincode);
  const gstin = text(dto.company?.gstin, dummy.gstin);
  const pan = text(dto.company?.pan, dummy.pan);
  const creditNoteNo = text(dto.creditNoteNumber, dummy.creditNoteNo);
  const creditNoteDate = text(dto.creditNoteDate, dummy.creditNoteDate);
  const invoiceNo = text(dto.invoiceNumber, dummy.invoiceNo);
  const invoiceIrn = text(dto.invoiceIrn, dummy.invoiceIrn);
  const reason = text(dto.reason, dummy.reason);
  const creditIrn = text(dto.irn?.irnNumber, dummy.creditIrn);
  const signedQr = text(dto.irn?.signedQr, dummy.signedQr);

  doc.fontSize(10).font("Helvetica").text(companyName, left, y, { width: pageWidth, align: "center" });
  y += 14;
  const addressLine = `${address}, ${city} - ${pincode}`;
  doc.fontSize(9).text(addressLine, left, y, { width: pageWidth, align: "center" });
  y += 20;

  const infoHeight = 68;
  doc.rect(left, y, pageWidth, infoHeight).stroke();
  const mid = left + pageWidth / 2;
  doc.fontSize(9)
    .text(`Credit Note No : ${creditNoteNo}`, left + 8, y + 8)
    .text(`Date : ${creditNoteDate}`, left + 8, y + 24)
    .text(`Invoice No : ${invoiceNo}`, left + 8, y + 40);
  doc.text(`Invoice IRN : ${invoiceIrn}`, mid, y + 8, { width: pageWidth / 2 - 16 })
    .text(`GSTIN : ${gstin}`, mid, y + 24)
    .text(`PAN : ${pan}`, mid, y + 40);
  y += infoHeight + 10;

  doc.fontSize(9).font("Helvetica-Bold").text("Reason", left, y);
  y += 12;
  doc.fontSize(9).font("Helvetica").text(reason, left, y, { width: pageWidth });
  y += 20;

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
  const items = dto.items && dto.items.length > 0 ? dto.items : [
    { description: "W", hsnSac: "c", quantity: 1, rate: 10, cgstRate: 9, sgstRate: 9, amount: 10 },
  ];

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
  const qrDataUrl = await QRCode.toDataURL(signedQr);
  const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
  const qrBuffer = Buffer.from(base64, "base64");
  doc.image(qrBuffer, left + pageWidth - 70, y + 8, { width: 54, height: 54 });
  y += irnBoxHeight + 10;

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
