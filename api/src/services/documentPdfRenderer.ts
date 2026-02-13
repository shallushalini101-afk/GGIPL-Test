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
  poNumber?: string;
  poDate?: string;
  invoiceNumber?: string;
  invoiceDate?: string;
  creditNoteNumber?: string;
  creditNoteDate?: string;
  debitNoteNumber?: string;
  debitNoteDate?: string;
};

const rupee = (value: number) =>
  Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const text = (val: string | number | string[] | null | undefined, fallback = "-") =>
  String(val ?? "").trim() || fallback;

async function loadLogoSource(logoUrl?: string): Promise<Buffer | string | null> {

  const potentialPaths = [
    path.resolve(process.cwd(), "assets/gg-logo.png"),
    path.resolve(process.cwd(), "api/assets/gg-logo.png"),
    path.resolve(__dirname, "../../assets/gg-logo.png"),
    path.resolve(__dirname, "../../../assets/gg-logo.png"),
  ];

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
      const resolved = path.isAbsolute(logoUrl) ? logoUrl : path.resolve(logoUrl);
      if (fs.existsSync(resolved)) return resolved;
      const resolvedRelative = path.resolve(process.cwd(), logoUrl);
      if (fs.existsSync(resolvedRelative)) return resolvedRelative;
    }
  }

  for (const p of potentialPaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function renderDocumentPdf(dto: DocumentPdfDTO) {
  const doc = new PDFDocument({ size: "A4", margin: 20 });
  const chunks: Buffer[] = [];
  doc.on("data", (c) => chunks.push(c));

  const logoSource = await loadLogoSource(dto.company.logoUrl);
  const copyLabels = dto.copyLabels && dto.copyLabels.length > 0 ? dto.copyLabels : dto.copyLabel ? [dto.copyLabel] : ["ORIGINAL"];

  const MARGIN = 20;
  const PAGE_WIDTH = 595.28;
  const PAGE_HEIGHT = 841.89;
  const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;

  const drawBorder = (y: number, height: number) => doc.rect(MARGIN, y, CONTENT_WIDTH, height).stroke();
  const drawHLine = (y: number) => doc.moveTo(MARGIN, y).lineTo(PAGE_WIDTH - MARGIN, y).stroke();
  const drawVLine = (x: number, y: number, height: number) => doc.moveTo(x, y).lineTo(x, y + height).stroke();

  const renderPage = async (copyLabel: string) => {
    let y = MARGIN;

    // --- Header Section ---
    doc.rect(MARGIN, y, CONTENT_WIDTH, 20).stroke();
    doc.fontSize(10).font("Helvetica-Bold").text(dto.title, MARGIN, y + 5, { width: CONTENT_WIDTH, align: "center" });
    doc.fontSize(9).text(`${copyLabel} COPY`, MARGIN + CONTENT_WIDTH - 100, y + 6, { width: 95, align: "right" });
    y += 20;

    doc.rect(MARGIN, y, CONTENT_WIDTH, 15).stroke();
    doc.fontSize(8).font("Helvetica").text(dto.subtitle || "", MARGIN, y + 4, { width: CONTENT_WIDTH, align: "center" });
    y += 15;

    // --- Company Info Section ---
    const companyBoxHeight = 70;
    doc.rect(MARGIN, y, CONTENT_WIDTH, companyBoxHeight).stroke();

    // Logo
    if (logoSource) {
      doc.image(logoSource, MARGIN + 10, y + 10, { width: 50 });
    }

    // Company Name (Red, Large, Center)
    doc.fillColor("#D40000").fontSize(16).font("Helvetica-Bold")
      .text("GG Instruments Pvt Ltd", MARGIN, y + 10, { width: CONTENT_WIDTH, align: "center" });

    // Address (Black, Small, Center)
    doc.fillColor("black").fontSize(9).font("Helvetica");
    const addr = `${dto.company.address}, ${dto.company.city}, ${dto.company.state} - ${dto.company.pincode}.`;
    const addrH = doc.heightOfString(addr, { width: CONTENT_WIDTH - 20 });

    doc.text(addr, MARGIN + 10, y + 35, { width: CONTENT_WIDTH - 20, align: "center" });

    const contact = `Phone No : ${text(dto.company.phone)}  E-mail : ${text(dto.company.email)}`;
    doc.text(contact, MARGIN, y + 35 + addrH + 2, { width: CONTENT_WIDTH, align: "center" });

    y += companyBoxHeight;

    // --- IRN Section ---
    doc.rect(MARGIN, y, CONTENT_WIDTH, 15).stroke(); // Header
    doc.fontSize(9).font("Helvetica-Bold").text("e-Service Invoice details", MARGIN, y + 3, { width: CONTENT_WIDTH, align: "center" });
    y += 15;

    const irnBoxHeight = 55;
    doc.rect(MARGIN, y, CONTENT_WIDTH, irnBoxHeight).stroke();

    if (dto.irn) {
      doc.fontSize(9).font("Helvetica-Bold");
      const irnX = MARGIN + 10;
      doc.text("Ack No :", irnX, y + 8).font("Helvetica").text(text(dto.irn.ackNumber), irnX + 50, y + 8);
      doc.font("Helvetica-Bold").text("Ack Date :", irnX, y + 22).font("Helvetica").text(text(dto.irn.ackDate), irnX + 50, y + 22);
      doc.font("Helvetica-Bold").text("IRN No :", irnX, y + 36).font("Helvetica").text(text(dto.irn.irnNumber), irnX + 50, y + 36, { width: 350 });

      // QR Code
      const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
      if (qrValue) {
        const qrDataUrl = await QRCode.toDataURL(qrValue);
        const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
        const qrBuffer = Buffer.from(base64, "base64");
        doc.image(qrBuffer, MARGIN + CONTENT_WIDTH - 60, y + 2, { width: 50, height: 50 });
      }
    }
    y += irnBoxHeight;

    // --- Invoice Details Grid ---
    // 3 Columns: 
    // Col 1: GSTIN, Invoice No, PO No, DC No
    // Col 2: PAN No, Date, PO Date, DC Date
    // Col 3: Range, Division, Commissionerate, Vehicle, E Way
    const gridHeight = 75;
    const col1Width = 180;
    const col2Width = 180;
    const col3Width = CONTENT_WIDTH - col1Width - col2Width; // ~175

    doc.rect(MARGIN, y, CONTENT_WIDTH, gridHeight).stroke();
    drawVLine(MARGIN + col1Width, y, gridHeight);
    drawVLine(MARGIN + col1Width + col2Width, y, gridHeight);

    const rowH = 15;
    doc.fontSize(8);

    // Col 1
    let cy = y + 4;
    const docNoItem = dto.documentInfoLeft.find(i => /Invoice No|Credit Note No|Debit Note No/i.test(i.label))
      || dto.documentInfoLeft.find(i => i.label.includes("No"));
    const docNoLabel = docNoItem ? docNoItem.label : "Invoice No";
    const docNoValue = docNoItem ? docNoItem.value : (dto.invoiceNumber || "-");

    const poNoItem = dto.documentInfoLeft.find(i => /P\.?O\.? (No|Number)/i.test(i.label)) || dto.documentInfoLeft.find(i => i.label.includes("PO"));
    const poNoLabel = "P.O. No.";
    const poNoValue = poNoItem ? poNoItem.value : (dto.poNumber || "-");

    const dcNoLabel = "D.C. No.";
    const dcNoValue = "-"; // Placeholder

    doc.font("Helvetica-Bold").text("GSTIN No", MARGIN + 5, cy).font("Helvetica").text(`: ${text(dto.company.gstin)}`, MARGIN + 60, cy); cy += rowH;
    doc.font("Helvetica-Bold").text(docNoLabel, MARGIN + 5, cy).font("Helvetica").text(`: ${text(docNoValue)}`, MARGIN + 60, cy); cy += rowH;
    doc.font("Helvetica-Bold").text(poNoLabel, MARGIN + 5, cy).font("Helvetica").text(`: ${text(poNoValue)}`, MARGIN + 60, cy); cy += rowH;
    doc.font("Helvetica-Bold").text(dcNoLabel, MARGIN + 5, cy).font("Helvetica").text(`: ${text(dcNoValue)}`, MARGIN + 60, cy);

    // Col 2
    cy = y + 4;
    const c2x = MARGIN + col1Width + 5;

    // Date Logic: Look for "Date" in Right (Invoice) or Left (Credit Note)
    const dateItem = dto.documentInfoRight.find(i => i.label === "Date")
      || dto.documentInfoLeft.find(i => i.label === "Date");
    const dateValue = dateItem ? dateItem.value : (dto.invoiceDate || "-");

    const poDateItem = dto.documentInfoRight.find(i => /PO Date/i.test(i.label));
    const poDateValue = poDateItem ? poDateItem.value : (dto.poDate || "-");

    doc.font("Helvetica-Bold").text("PAN No", c2x, cy).font("Helvetica").text(`: ${text(dto.company.pan)}`, c2x + 50, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("Date", c2x, cy).font("Helvetica").text(`: ${text(dateValue)}`, c2x + 50, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("P.O. Date", c2x, cy).font("Helvetica").text(`: ${text(poDateValue)}`, c2x + 50, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("D.C. Date", c2x, cy).font("Helvetica").text(`: -`, c2x + 50, cy); // D.C. Date placeholder

    // Col 3
    cy = y + 4;
    const c3x = MARGIN + col1Width + col2Width + 5;
    doc.font("Helvetica-Bold").text("Range", c3x, cy).font("Helvetica").text(`: ${text(dto.company.gstRange)}`, c3x + 80, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("Division", c3x, cy).font("Helvetica").text(`: ${text(dto.company.gstDivision)}`, c3x + 80, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("Commissionerate", c3x, cy).font("Helvetica").text(`: ${text(dto.company.gstCommissionerate)}`, c3x + 80, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("Vehicle No", c3x, cy).font("Helvetica").text(`: -`, c3x + 80, cy); cy += rowH;
    doc.font("Helvetica-Bold").text("E Way Bill No", c3x, cy).font("Helvetica").text(`: -`, c3x + 80, cy);

    y += gridHeight;

    // --- Buyer / Consignee ---
    // Header Row
    doc.rect(MARGIN, y, CONTENT_WIDTH, 15).stroke();
    drawVLine(MARGIN + CONTENT_WIDTH / 2, y, 15);
    doc.fontSize(8).font("Helvetica-Bold"); // Change to regular if needed matches image
    doc.text("Details of Buyer(Bill To)", MARGIN, y + 4, { width: CONTENT_WIDTH / 2, align: "center" });
    doc.text("Details of Consignee (Ship to)", MARGIN + CONTENT_WIDTH / 2, y + 4, { width: CONTENT_WIDTH / 2, align: "center" });
    y += 15;

    const buyerBoxHeight = 90;
    doc.rect(MARGIN, y, CONTENT_WIDTH, buyerBoxHeight).stroke();
    drawVLine(MARGIN + CONTENT_WIDTH / 2, y, buyerBoxHeight);

    const renderParty = (party: DocumentPdfParty | undefined, bx: number, by: number, w: number) => {
      if (!party) return;
      let py = by + 4;
      doc.font("Helvetica-Bold").text("Name", bx + 5, py).text(":", bx + 45, py).font("Helvetica").text(text(party.name), bx + 55, py, { width: w - 60 }); py += 12;

      const addrFull = `${text(party.address)}${party.city ? ", " + party.city : ""}`;
      const addrH = doc.heightOfString(addrFull, { width: w - 60 });
      doc.font("Helvetica-Bold").text("Address", bx + 5, py).text(":", bx + 45, py).font("Helvetica").text(addrFull, bx + 55, py, { width: w - 60 });
      py += Math.max(24, addrH + 2);

      doc.font("Helvetica-Bold").text("State", bx + 5, py).text(":", bx + 45, py).font("Helvetica").text(text(party.state), bx + 55, py);
      doc.font("Helvetica-Bold").text("State Code", bx + 130, py).text(":", bx + 185, py).font("Helvetica").text(text(party.stateCode), bx + 195, py);
      py += 12;

      doc.font("Helvetica-Bold").text("GSTIN No", bx + 5, py).text(":", bx + 45, py).font("Helvetica").text(text(party.gstin), bx + 55, py);
    };

    renderParty(dto.buyer, MARGIN, y, CONTENT_WIDTH / 2);
    renderParty(dto.consignee || dto.buyer, MARGIN + CONTENT_WIDTH / 2, y, CONTENT_WIDTH / 2);
    y += buyerBoxHeight;

    // --- Items Table ---
    // Cols: Sl No (25), Desc (130), HSN (40), Qty (25), Unit (30), Price (50), Taxable (60), CGST(%, Amt) (60), SGST (60), IGST (60), Total (60)
    // Adjust widths to fit 555
    // Sl: 20
    // Desc: 110
    // HSN: 45
    // Qty: 25
    // Unit: 30
    // Price: 45
    // Taxable: 55
    // CGST: 55 (split 20, 35)
    // SGST: 55 (split 20, 35)
    // IGST: 55 (split 20, 35)
    // Total: 60

    const cw = [20, 110, 45, 25, 30, 45, 55, 55, 55, 55, 60];
    const headers = ["Sl No.", "Item Description", "HSN/SAC Code", "Qty", "Unit", "Price", "Taxable Value", "CGST", "SGST", "IGST", "Total"];
    const subHeaders = ["", "", "", "", "", "", "", "%   Amt (Rs.)", "%   Amt (Rs.)", "%   Amt (Rs.)", ""];

    const tableHeaderHeight = 30;
    doc.rect(MARGIN, y, CONTENT_WIDTH, tableHeaderHeight).stroke();

    // Draw vertical lines for columns
    let cx = MARGIN;
    cw.forEach((w, i) => {
      if (i > 0) drawVLine(cx, y, tableHeaderHeight);

      // Header Text
      doc.fontSize(7).font("Helvetica-Bold");
      if (["CGST", "SGST", "IGST"].includes(headers[i])) {
        // Split header
        doc.text(headers[i], cx, y + 2, { width: w, align: "center" });
        // Localized divider for sub-header
        doc.moveTo(cx, y + 15).lineTo(cx + w, y + 15).stroke();
        doc.text("%   Amt (Rs.)", cx, y + 17, { width: w, align: "center" });
      } else {
        doc.text(headers[i], cx, y + 10, { width: w, align: "center" });
      }
      cx += w;
    });
    y += tableHeaderHeight;

    // Items
    const items = dto.items.length > 0 ? dto.items : [{ description: "-", hsnSac: "-", quantity: 0, unit: "-", rate: 0, taxableAmount: 0, cgstRate: 0, sgstRate: 0, igstRate: 0 }];

    items.forEach((item, idx) => {
      const descHeight = doc.heightOfString(item.description, { width: cw[1] - 4 });
      const rowHeight = Math.max(20, descHeight + 10);

      // Check for page break
      if (y + rowHeight > PAGE_HEIGHT - 100) {
        doc.addPage();
        y = MARGIN;
        // Redraw Header? Maybe too complex for now, assume single page or simple break
      }

      doc.rect(MARGIN, y, CONTENT_WIDTH, rowHeight).stroke();
      cx = MARGIN;

      // Vertical Lines
      cw.forEach((w, i) => {
        if (i > 0) drawVLine(cx, y, rowHeight);
        cx += w;
      });

      // Values
      cx = MARGIN;
      const getVal = (i: number) => {
        switch (i) {
          case 0: return String(idx + 1);
          case 1: return item.description;
          case 2: return item.hsnSac;
          case 3: return String(item.quantity);
          case 4: return item.unit;
          case 5: return rupee(item.rate);
          case 6: return rupee(item.taxableAmount);
          case 7: return `${item.cgstRate || 0}   ${rupee(item.cgstAmount ?? (item.taxableAmount * (item.cgstRate / 100)))}`;
          case 8: return `${item.sgstRate || 0}   ${rupee(item.sgstAmount ?? (item.taxableAmount * (item.sgstRate / 100)))}`;
          case 9: return `${item.igstRate || 0}   ${rupee(item.igstAmount ?? (item.taxableAmount * (item.igstRate / 100)))}`;
          case 10: return rupee(item.totalAmount ?? 0);
          default: return "";
        }
      }

      doc.fontSize(7).font("Helvetica");
      cw.forEach((w, i) => {
        const val = getVal(i);
        const align = i === 1 ? "left" : "center";
        // Special handling for tax columns to align % and Amt? Just center for now as text
        doc.text(val, cx + 2, y + 6, { width: w - 4, align: (align as any) });
        cx += w;
      });
      y += rowHeight;
    });

    // --- Footer / Totals ---
    // Totals Row
    const totalRowHeight = 20;
    doc.rect(MARGIN, y, CONTENT_WIDTH, totalRowHeight).stroke();
    // Reconstruct vertical lines for totals (skip desc/qty/etc, just align with values)
    cx = MARGIN;
    cw.forEach((w, i) => {
      if (i > 0) drawVLine(cx, y, totalRowHeight);
      if (i === 1) { // Total Label under Description
        doc.font("Helvetica-Bold").text("Total", cx + 2, y + 6, { width: w - 4, align: "right" });
      }
      if (i === 3) { // Total Qty
        const totQty = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
        doc.font("Helvetica-Bold").text(String(totQty), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === 6) { // Taxable Total
        const totTaxable = items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
        doc.font("Helvetica-Bold").text(rupee(totTaxable), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === 7) { // CGST Total
        const tot = items.reduce((sum, it) => sum + Number(it.cgstAmount ?? (it.taxableAmount * (it.cgstRate / 100))), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === 8) { // SGST Total
        const tot = items.reduce((sum, it) => sum + Number(it.sgstAmount ?? (it.taxableAmount * (it.sgstRate / 100))), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === 9) { // IGST Total
        const tot = items.reduce((sum, it) => sum + Number(it.igstAmount ?? (it.taxableAmount * (it.igstRate / 100))), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === 10) { // Grand Total
        const tot = items.reduce((sum, it) => sum + Number(it.totalAmount || 0), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }

      cx += w;
    });
    y += totalRowHeight;

    // Tax Summary Box (Right Aligned)
    const summaryBoxWidth = cw[7] + cw[8] + cw[9] + cw[10]; // last 4 cols
    const summaryX = MARGIN + CONTENT_WIDTH - summaryBoxWidth;

    const summaryHeight = 60; // 3 rows: Taxable, CGST/SGST, SubTotal
    doc.rect(summaryX, y, summaryBoxWidth, summaryHeight).stroke();

    // Draw row lines inside summary box only
    doc.moveTo(summaryX, y + 20).lineTo(summaryX + summaryBoxWidth, y + 20).stroke();
    doc.moveTo(summaryX, y + 40).lineTo(summaryX + summaryBoxWidth, y + 40).stroke();

    // Labels
    const labelW = cw[7] + cw[8] + cw[9];
    const valW = cw[10];

    doc.font("Helvetica").text("Taxable Value", summaryX + 5, y + 6, { width: labelW - 10, align: "right" });
    const totTaxable = items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
    doc.font("Helvetica-Bold").text(rupee(totTaxable), summaryX + labelW, y + 6, { width: valW - 4, align: "center" });

    doc.font("Helvetica").text("CGST + SGST + IGST Total", summaryX + 5, y + 26, { width: labelW - 10, align: "right" });
    const totTax = items.reduce((sum, it) => sum + (it.cgstAmount || 0) + (it.sgstAmount || 0) + (it.igstAmount || 0), 0); // Simplified
    doc.font("Helvetica-Bold").text(rupee(totTax), summaryX + labelW, y + 26, { width: valW - 4, align: "center" });

    doc.font("Helvetica").text("Sub Total", summaryX + 5, y + 46, { width: labelW - 10, align: "right" });
    const grandTot = items.reduce((sum, it) => sum + Number(it.totalAmount || 0), 0);
    doc.font("Helvetica-Bold").text(rupee(grandTot), summaryX + labelW, y + 46, { width: valW - 4, align: "center" });

    // Amount in Words (Left)
    const wordsWidth = CONTENT_WIDTH - summaryBoxWidth;
    doc.rect(MARGIN, y, wordsWidth, 40).stroke(); // Height for words
    doc.text("Tax Payable (In Words) : " + text(dto.amountInWords), MARGIN + 5, y + 15, { width: wordsWidth - 10 });

    y += summaryHeight; // Move past summary box

    // Invoice Total Row
    doc.rect(MARGIN, y, CONTENT_WIDTH, 20).stroke();
    doc.text("Invoice Value (In Words) : " + text(dto.amountInWords), MARGIN + 5, y + 6, { width: wordsWidth - 10 });

    doc.font("Helvetica-Bold").text("Invoice Total", summaryX + 5, y + 6, { width: labelW - 10, align: "right" });
    doc.text(rupee(grandTot), summaryX + labelW, y + 6, { width: valW - 4, align: "center" });
    y += 20;

    // Bottom Footer (Terms & Signatures)
    const footerHeight = 100;
    doc.rect(MARGIN, y, CONTENT_WIDTH, footerHeight).stroke();

    // Terms (Left)
    doc.fontSize(8).font("Helvetica-Bold").text("Terms & Conditions :", MARGIN + 5, y + 5);
    doc.font("Helvetica");
    const notes = dto.notes || ["1. All disputes subject to Bangalore Jurisdiction only.", "2. No Claim for damage of goods...", "3. Interest @24%..."];
    notes.forEach((note, i) => {
      doc.text(note, MARGIN + 5, y + 18 + (i * 12));
    });

    // Signatures (Right)
    const sigX = MARGIN + CONTENT_WIDTH / 2;
    doc.font("Helvetica").text("Prepared by", sigX + 20, y + 30);
    doc.text("Checked by", sigX + 100, y + 30);

    doc.text("For GG Instruments Pvt Ltd", sigX, y + 5, { width: CONTENT_WIDTH / 2 - 5, align: "right" });
    doc.font("Helvetica").text("Authorised Signatory", sigX, y + 80, { width: CONTENT_WIDTH / 2 - 5, align: "right" });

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
