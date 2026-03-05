
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import fs from "node:fs";
import path from "node:path";
import { amountToWords } from "../utils/amountToWords";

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
  displayTotalAmount?: number;
  hideQuantityColumn?: boolean;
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
  const drawExtraTablesPage = () => {
    if (!dto.extraTables || dto.extraTables.length === 0) return;
    let y = MARGIN + 20;

    doc.font("Helvetica-Bold").fontSize(11).text("Travel Expense Details", MARGIN, y, { width: CONTENT_WIDTH, align: "center" });
    y += 20;

    dto.extraTables.forEach((table) => {
      if (table.title) {
        doc.font("Helvetica-Bold").fontSize(10).text(table.title, MARGIN, y, { width: CONTENT_WIDTH, align: "center" });
        y += 18;
      }

      const baseWidths = table.columnWidths && table.columnWidths.length === table.columns.length
        ? table.columnWidths
        : new Array(table.columns.length).fill(CONTENT_WIDTH / table.columns.length);
      const baseTotalWidth = baseWidths.reduce((sum, w) => sum + w, 0);
      const scale = baseTotalWidth > CONTENT_WIDTH ? (CONTENT_WIDTH / baseTotalWidth) : 1;
      const widths = baseWidths.map((w) => Math.max(45, Math.floor(w * scale)));
      let totalWidth = widths.reduce((sum, w) => sum + w, 0);
      if (totalWidth > CONTENT_WIDTH) {
        const overflow = totalWidth - CONTENT_WIDTH;
        widths[widths.length - 1] = Math.max(45, widths[widths.length - 1] - overflow);
        totalWidth = widths.reduce((sum, w) => sum + w, 0);
      }
      const startX = MARGIN + Math.max(0, (CONTENT_WIDTH - totalWidth) / 2);

      const headerH = 22;
      doc.rect(startX, y, totalWidth, headerH).stroke();
      let cx = startX;
      widths.forEach((w, idx) => {
        if (idx > 0) drawVLine(cx, y, headerH);
        doc.font("Helvetica-Bold").fontSize(8).text(table.columns[idx], cx + 3, y + 7, { width: w - 6, align: "center" });
        cx += w;
      });
      y += headerH;

      table.rows.forEach((row) => {
        const rowH = Math.max(
          22,
          ...widths.map((w, idx) =>
            doc.font("Helvetica").fontSize(8).heightOfString(text(row[idx], "-"), {
              width: w - 6,
              align: (table.columnAligns?.[idx] as "left" | "center" | "right" | undefined) || "left",
            }) + 8
          )
        );
        doc.rect(startX, y, totalWidth, rowH).stroke();
        cx = startX;
        widths.forEach((w, idx) => {
          if (idx > 0) drawVLine(cx, y, rowH);
          const align = table.columnAligns?.[idx] as "left" | "center" | "right" | undefined;
          doc.font("Helvetica").fontSize(8).text(text(row[idx], "-"), cx + 3, y + 5, { width: w - 6, align: align || "left" });
          cx += w;
        });
        y += rowH;
      });
      y += 16;
    });
  };

  const renderPage = async (copyLabel: string) => {
    let y = MARGIN;
    doc.lineWidth(0.8);

    // --- Header Section ---
    doc.rect(MARGIN, y, CONTENT_WIDTH, 20).stroke();
    doc.fontSize(10).font("Helvetica-Bold").text(dto.title, MARGIN, y + 5, { width: CONTENT_WIDTH, align: "center" });
    doc.fontSize(9).text(`${copyLabel} COPY`, MARGIN + CONTENT_WIDTH - 100, y + 6, { width: 95, align: "right" });
    y += 20;

    doc.rect(MARGIN, y, CONTENT_WIDTH, 15).stroke();
    doc.fontSize(8).font("Helvetica").text(dto.subtitle || "", MARGIN, y + 4, { width: CONTENT_WIDTH, align: "center" });
    y += 15;

    // --- Company Info Section ---
    const companyBoxHeight = 60;
    doc.rect(MARGIN, y, CONTENT_WIDTH, companyBoxHeight).stroke();

    // Centered Logo (Contains icon + text)
    if (logoSource) {
      const logow = 140;
      doc.image(logoSource, MARGIN + (CONTENT_WIDTH - logow) / 2, y + 5, { width: logow });
    }

    // Address (Black, Small, Center)
    doc.fillColor("black").fontSize(9).font("Helvetica");
    const addr = `${dto.company.address}, ${dto.company.city}, ${dto.company.state} - ${dto.company.pincode}.`;
    const addrH = doc.heightOfString(addr, { width: CONTENT_WIDTH - 20 });

    doc.text(addr, MARGIN + 10, y + 28, { width: CONTENT_WIDTH - 20, align: "center" });

    const contact = `Phone No : ${text(dto.company.phone)}  E-mail : ${text(dto.company.email)}`;
    doc.text(contact, MARGIN, y + 28 + addrH + 2, { width: CONTENT_WIDTH, align: "center" });

    y += companyBoxHeight;

    // --- IRN Section ---
    doc.rect(MARGIN, y, CONTENT_WIDTH, 15).stroke(); // Header
    doc.fontSize(9).font("Helvetica-Bold").text(dto.sectionTitle || "e-Service Invoice details", MARGIN, y + 3, { width: CONTENT_WIDTH, align: "center" });
    y += 15;

    const irnBoxHeight = 85;
    doc.rect(MARGIN, y, CONTENT_WIDTH, irnBoxHeight).stroke();

    if (dto.irn) {
      doc.fontSize(9).font("Helvetica-Bold");
      const irnX = MARGIN + 10;
      const irnOffset = 20;
      doc.text("Ack No :", irnX, y + irnOffset).font("Helvetica").text(text(dto.irn.ackNumber), irnX + 50, y + irnOffset);
      doc.font("Helvetica-Bold").text("Ack Date :", irnX, y + irnOffset + 14).font("Helvetica").text(text(dto.irn.ackDate), irnX + 50, y + irnOffset + 14);
      doc.font("Helvetica-Bold").text("IRN No :", irnX, y + irnOffset + 28).font("Helvetica").text(text(dto.irn.irnNumber), irnX + 50, y + irnOffset + 28, { width: 350 });

      // QR Code
      const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
      if (qrValue) {
        const qrDataUrl = await QRCode.toDataURL(qrValue);
        const base64 = qrDataUrl.replace(/^data:image\/png;base64,/, "");
        const qrBuffer = Buffer.from(base64, "base64");
        doc.image(qrBuffer, MARGIN + CONTENT_WIDTH - 75, y + 12, { width: 60, height: 60 });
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
    const docNoItem = dto.documentInfoLeft.find(i => /Invoice No|Credit Note No|Debit Note No|Credit Invoice No|Debit Invoice No/i.test(i.label))
      || dto.documentInfoLeft.find(i => i.label.includes("No"));
    const docNoLabel = docNoItem ? docNoItem.label : "Invoice No";
    const docNoValue = docNoItem ? docNoItem.value : (dto.invoiceNumber || "-");

    const poNoItem =
      dto.documentInfoLeft.find(i => /P\.?\s*O\.?\s*(No\.?|Number)/i.test(i.label)) ||
      dto.documentInfoLeft.find(i => /PO/i.test(i.label));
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

    const poDateItem = dto.documentInfoRight.find(i => /P\.?\s*O\.?\s*Date/i.test(i.label));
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

    const measurePartyHeight = (party: DocumentPdfParty | undefined, w: number) => {
      if (!party) return 56;
      const addrFull = `${text(party.address)}${party.city ? ", " + party.city : ""}`;
      const addrH = doc.heightOfString(addrFull, { width: w - 60 });
      // Name + Address + State/Code + GSTIN + paddings
      return 12 + Math.max(24, addrH + 2) + 12 + 12 + 10;
    };

    const halfWidth = CONTENT_WIDTH / 2;
    const buyerBoxHeight = Math.max(56, measurePartyHeight(dto.buyer, halfWidth), measurePartyHeight(dto.consignee || dto.buyer, halfWidth));
    doc.rect(MARGIN, y, CONTENT_WIDTH, buyerBoxHeight).stroke();
    drawVLine(MARGIN + halfWidth, y, buyerBoxHeight);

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

    renderParty(dto.buyer, MARGIN, y, halfWidth);
    renderParty(dto.consignee || dto.buyer, MARGIN + halfWidth, y, halfWidth);
    y += buyerBoxHeight;

    // --- Items Table ---
    const showQuantityColumn = !dto.hideQuantityColumn;
    const cw = showQuantityColumn
      ? [20, 110, 45, 25, 30, 45, 55, 55, 55, 55, 60] // total: 555
      : [20, 140, 54, 30, 55, 65, 65, 65, 61]; // total: 555
    const primaryTaxItem = dto.items.find((it) => Number(it.taxableAmount || 0) > 0) || dto.items[0];
    const fmtRate = (rate: number | undefined) => {
      const n = Number(rate || 0);
      if (!Number.isFinite(n)) return "0";
      return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
    };
    const cgstHeader = `CGST @ ${fmtRate(primaryTaxItem?.cgstRate)}%`;
    const sgstHeader = `SGST @ ${fmtRate(primaryTaxItem?.sgstRate)}%`;
    const igstHeader = `IGST @ ${fmtRate(primaryTaxItem?.igstRate)}%`;

    // Removed Price column when showQuantityColumn is false
    const headers = showQuantityColumn
      ? ["Sl No.", "Item Description", "HSN/SAC Code", "Qty", "Unit", "Price", "Taxable Value", cgstHeader, sgstHeader, igstHeader, "Total"]
      : ["Sl No.", "Item Description", "HSN/SAC Code", "Unit", "Taxable Value", cgstHeader, sgstHeader, igstHeader, "Total"];

    const tableHeaderHeight = 30;
    doc.rect(MARGIN, y, CONTENT_WIDTH, tableHeaderHeight).stroke();

    let cx = MARGIN;
    cw.forEach((w, i) => {
      if (i > 0) drawVLine(cx, y, tableHeaderHeight);
      doc.fontSize(7).font("Helvetica-Bold");
      if ([cgstHeader, sgstHeader, igstHeader].includes(headers[i])) {
        doc.text(headers[i], cx, y + 2, { width: w, align: "center" });
        doc.moveTo(cx, y + 15).lineTo(cx + w, y + 15).stroke();
        doc.text("Amt (Rs.)", cx, y + 17, { width: w, align: "center" });
      } else {
        doc.text(headers[i], cx, y + 10, { width: w, align: "center" });
      }
      cx += w;
    });
    y += tableHeaderHeight;

    const tableTopY = y;
    const items = dto.items.length > 0 ? dto.items : [{ description: "-", hsnSac: "-", quantity: 0, unit: "-", rate: 0, taxableAmount: 0, cgstRate: 0, sgstRate: 0, igstRate: 0 }];

    const calcCgst = (item: DocumentPdfItem) => Number((item.cgstAmount ?? (item.taxableAmount * (item.cgstRate / 100))) || 0);
    const calcSgst = (item: DocumentPdfItem) => Number((item.sgstAmount ?? (item.taxableAmount * (item.sgstRate / 100))) || 0);
    const calcIgst = (item: DocumentPdfItem) => Number((item.igstAmount ?? (item.taxableAmount * (item.igstRate / 100))) || 0);
    const calcTotal = (item: DocumentPdfItem) => {
      const explicit = Number(item.totalAmount ?? 0);
      if (explicit > 0) return explicit;
      return Number(item.taxableAmount || 0) + calcCgst(item) + calcSgst(item) + calcIgst(item);
    };

    // Pin footer to bottom
    const FOOTER_RESERVED = 220;
    const targetTableEndY = PAGE_HEIGHT - MARGIN - FOOTER_RESERVED;

    items.forEach((item, idx) => {
      const descHeight = doc.heightOfString(item.description, { width: cw[1] - 4 });
      const rowHeight = Math.max(20, descHeight + 10);

      if (y + rowHeight > targetTableEndY - 20) {
        // Simple page break logic: close current page border and start new
        doc.rect(MARGIN, tableTopY, CONTENT_WIDTH, y - tableTopY).stroke();
        doc.addPage();
        y = MARGIN + 150; // Approximated header height for subsequent pages
        // (Full multi-page header redraw omitted for brevity, but this handles basic split)
      }

      doc.rect(MARGIN, y, CONTENT_WIDTH, rowHeight).stroke();
      cx = MARGIN;
      cw.forEach((w, i) => {
        if (i > 0) drawVLine(cx, y, rowHeight);
        cx += w;
      });

      cx = MARGIN;
      const rowValues = showQuantityColumn
        ? [
          String(idx + 1),
          item.description,
          item.hsnSac,
          String(item.quantity),
          item.unit,
          rupee(item.rate),
          rupee(item.taxableAmount),
          rupee(calcCgst(item)),
          rupee(calcSgst(item)),
          rupee(calcIgst(item)),
          rupee(calcTotal(item)),
        ]
        : [
          String(idx + 1),
          item.description,
          item.hsnSac,
          item.unit,
          rupee(item.taxableAmount),
          rupee(calcCgst(item)),
          rupee(calcSgst(item)),
          rupee(calcIgst(item)),
          rupee(calcTotal(item)),
        ];

      doc.fontSize(7).font("Helvetica");
      cw.forEach((w, i) => {
        doc.text(rowValues[i] || "", cx + 2, y + 6, { width: w - 4, align: i === 1 ? "left" : "center" });
        cx += w;
      });
      y += rowHeight;
    });

    // AUTO-EXTEND TABLE Vertically
    if (y < targetTableEndY) {
      doc.rect(MARGIN, y, CONTENT_WIDTH, targetTableEndY - y).stroke();
      cx = MARGIN;
      cw.forEach((w, i) => {
        if (i > 0) drawVLine(cx, y, targetTableEndY - y);
        cx += w;
      });
      y = targetTableEndY;
    }

    // --- Footer / Totals ---
    const descCol = 1;
    const qtyCol = showQuantityColumn ? 3 : -1;
    const taxableCol = showQuantityColumn ? 6 : 5;
    const cgstCol = showQuantityColumn ? 7 : 6;
    const sgstCol = showQuantityColumn ? 8 : 7;
    const totalCol = showQuantityColumn ? 10 : 9;

    const totalRowHeight = 20;
    doc.rect(MARGIN, y, CONTENT_WIDTH, totalRowHeight).stroke();
    cx = MARGIN;
    cw.forEach((w, i) => {
      if (i > 0) drawVLine(cx, y, totalRowHeight);
      if (i === descCol) doc.font("Helvetica-Bold").text("Total", cx + 2, y + 6, { width: w - 4, align: "right" });
      if (qtyCol >= 0 && i === qtyCol) {
        const totQty = items.reduce((sum, it) => sum + Number(it.quantity || 0), 0);
        doc.font("Helvetica-Bold").text(String(totQty), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === taxableCol) {
        const totTaxable = items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
        doc.font("Helvetica-Bold").text(rupee(totTaxable), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === cgstCol) {
        const tot = items.reduce((sum, it) => sum + calcCgst(it), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === sgstCol) {
        const tot = items.reduce((sum, it) => sum + calcSgst(it), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      if (i === totalCol) {
        const tot = items.reduce((sum, it) => sum + calcTotal(it), 0);
        doc.font("Helvetica-Bold").text(rupee(tot), cx + 2, y + 6, { width: w - 4, align: "center" });
      }
      cx += w;
    });
    y += totalRowHeight;

    const summaryStartCol = showQuantityColumn ? 7 : 6;
    const summaryBoxWidth = cw.slice(summaryStartCol).reduce((sum, w) => sum + w, 0);
    const summaryX = MARGIN + CONTENT_WIDTH - summaryBoxWidth;

    const labelW = cw.slice(summaryStartCol, cw.length - 1).reduce((sum, w) => sum + w, 0);
    const valW = cw[cw.length - 1];
    const totTaxable = items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
    const totCgst = items.reduce((sum, it) => sum + calcCgst(it), 0);
    const totSgst = items.reduce((sum, it) => sum + calcSgst(it), 0);
    const totIgst = items.reduce((sum, it) => sum + calcIgst(it), 0);
    const totalTaxAmount = totCgst + totSgst + totIgst;
    const grandTot = items.reduce((sum, it) => sum + calcTotal(it), 0);
    const invoiceTotalDisplay = dto.displayTotalAmount != null ? Number(dto.displayTotalAmount || 0) : grandTot;
    const cgstRateLabel = fmtRate(primaryTaxItem?.cgstRate);
    const sgstRateLabel = fmtRate(primaryTaxItem?.sgstRate);
    const igstRateLabel = fmtRate(primaryTaxItem?.igstRate);
    const summaryRows = [
      { label: "Taxable Value", amount: totTaxable },
      ...(totIgst > 0
        ? [{ label: `IGST TOTAL @ ${igstRateLabel} %`, amount: totIgst }]
        : [
          { label: `CGST TOTAL @ ${cgstRateLabel} %`, amount: totCgst },
          { label: `SGST TOTAL @ ${sgstRateLabel} %`, amount: totSgst },
        ]),
      { label: "Total GST (CGST + SGST)", amount: totalTaxAmount },
    ];
    const wordsWidth = CONTENT_WIDTH - summaryBoxWidth;
    const summaryRowHeight = 16;
    const taxWordsText = "Tax Payable (In Words) : " + text(amountToWords(Number(totalTaxAmount || 0)));
    const taxWordsHeight = doc.font("Helvetica").fontSize(8).heightOfString(taxWordsText, { width: wordsWidth - 10 });
    const summaryRowsHeight = summaryRows.length * summaryRowHeight;
    const summaryHeight = Math.max(summaryRowsHeight, taxWordsHeight + 10);
    doc.rect(summaryX, y, summaryBoxWidth, summaryHeight).stroke();
    summaryRows.forEach((_row, idx) => {
      if (idx > 0) {
        doc.moveTo(summaryX, y + (idx * summaryRowHeight)).lineTo(summaryX + summaryBoxWidth, y + (idx * summaryRowHeight)).stroke();
      }
    });
    const summaryRowsTopY = y + Math.max(0, (summaryHeight - summaryRowsHeight) / 2);
    summaryRows.forEach((row, idx) => {
      const rowY = summaryRowsTopY + (idx * summaryRowHeight) + 4;
      doc.font(idx === summaryRows.length - 1 ? "Helvetica-Bold" : "Helvetica").fontSize(8).text(row.label, summaryX + 5, rowY, { width: labelW - 10, align: "right" });
      doc.font("Helvetica-Bold").text(rupee(row.amount), summaryX + labelW, rowY, { width: valW - 4, align: "center" });
    });

    doc.rect(MARGIN, y, wordsWidth, summaryHeight).stroke();
    doc.font("Helvetica").fontSize(8).text(taxWordsText, MARGIN + 5, y + 5, { width: wordsWidth - 10 });
    y += summaryHeight;

    const invoiceWordsText = "Invoice Value (In Words) : " + text(dto.amountInWords || amountToWords(Number(invoiceTotalDisplay || 0)));
    const invoiceWordsHeight = doc.font("Helvetica").fontSize(8).heightOfString(invoiceWordsText, { width: wordsWidth - 10 });
    const invoiceRowHeight = Math.max(20, invoiceWordsHeight + 10);
    const invoiceMetricY = y + Math.max(6, (invoiceRowHeight - 10) / 2);
    doc.rect(MARGIN, y, CONTENT_WIDTH, invoiceRowHeight).stroke();
    doc.font("Helvetica").fontSize(8).text(invoiceWordsText, MARGIN + 5, y + 5, { width: wordsWidth - 10 });
    doc.font("Helvetica-Bold").fontSize(8).text("Invoice Total", summaryX + 5, invoiceMetricY, { width: labelW - 10, align: "right" });
    doc.text(rupee(invoiceTotalDisplay), summaryX + labelW, invoiceMetricY, { width: valW - 4, align: "center" });
    y += invoiceRowHeight;

    const notes = dto.notes || [
      "All disputes subject to Bangalore Jurisdiction only.",
      "No Claim for damage of goods will be Considered unless made within 24 hours from receipt of goods.",
      "Interest @24% per annum will be charged, if not paid on due date.",
      "certified that the particulars given above are true and correct.",
    ];
    const cleanedNotes = notes
      .map((note) => String(note).replace(/^\s*\d+[).\s-]*/, "").trim())
      .filter((note) => note.length > 0);
    const termsNotes = cleanedNotes;
    const leftColWidth = Math.floor(CONTENT_WIDTH * 0.5);
    const notesX = MARGIN + 5;
    const pageBottomY = PAGE_HEIGHT - MARGIN;
    const footerTopGap = 6;
    const availableFooterHeight = Math.max(0, pageBottomY - (y + footerTopGap));
    const notesContentWidth = leftColWidth - 12;
    const wrapTermsText = (input: string, maxCharsPerLine = 58) => {
      const withPreferredBreak = String(input || "").replace(/\bunless\s+/i, "unless\n");
      const seededLines = withPreferredBreak
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      const lines: string[] = [];
      seededLines.forEach((seed) => {
        const words = seed.split(/\s+/).filter(Boolean);
        let current = "";
        words.forEach((word) => {
          const next = current ? `${current} ${word}` : word;
          if (next.length > maxCharsPerLine && current) {
            lines.push(current);
            current = word;
          } else {
            current = next;
          }
        });
        if (current) lines.push(current);
      });
      return lines.join("\n");
    };
    const noteLines = termsNotes.map((note, idx) => `${idx + 1}. ${wrapTermsText(String(note || ""))}`);
    const notesBlockHeight = noteLines.reduce(
      (sum, line) => sum + doc.font("Helvetica").fontSize(6.5).heightOfString(line, { width: notesContentWidth, align: "left" }) + 1,
      0
    );
    const footerHeightNeeded = Math.max(102, 30 + notesBlockHeight + 28);
    const footerHeight = Math.min(footerHeightNeeded, availableFooterHeight);
    const footerY = pageBottomY - footerHeight;
    const notesStartY = footerY + 14;
    const footerLineY = footerY + footerHeight - 16;
    const receiverRowY = footerLineY - 11;

    doc.rect(MARGIN, footerY, CONTENT_WIDTH, footerHeight).stroke();

    doc.fontSize(6.5).font("Helvetica-Bold").text("Terms & Conditions :", notesX, footerY + 4);
    doc.font("Helvetica");
    let ny = notesStartY;
    noteLines.forEach((line) => {
      const h = doc.fontSize(6.5).heightOfString(line, { width: notesContentWidth, align: "left" });
      doc.text(line, notesX, ny, { width: notesContentWidth, align: "left" });
      ny += h + 1;
    });
    const signatureRowY = footerY + 36;

    const signBlockX = MARGIN + leftColWidth - 26;
    const signLabelWidth = 72;
    const signGap = 10;
    const preparedX = signBlockX;
    const checkedX = preparedX + signLabelWidth + signGap;
    doc.fontSize(8).text("For GG Instruments Pvt Ltd", MARGIN + CONTENT_WIDTH - 190, footerY + 4, { width: 185, align: "right" });
    doc.fontSize(7).text("Prepared by", preparedX, signatureRowY, { width: signLabelWidth, align: "left" });
    doc.text("Checked by", checkedX, signatureRowY, { width: signLabelWidth, align: "left" });
    doc.text("Receiver's signature with seal", MARGIN + 10, receiverRowY, { width: CONTENT_WIDTH - 20, align: "center" });
    doc.text("Authorised Signatory", MARGIN + CONTENT_WIDTH - 190, receiverRowY, { width: 185, align: "right" });
    doc.moveTo(MARGIN, footerLineY).lineTo(MARGIN + CONTENT_WIDTH, footerLineY).stroke();

  };

  for (let idx = 0; idx < copyLabels.length; idx += 1) {
    if (idx > 0) doc.addPage();
    await renderPage(copyLabels[idx]);
  }

  if (dto.extraTables && dto.extraTables.length > 0) {
    doc.addPage();
    drawExtraTablesPage();
  }

  return await new Promise<Buffer>((resolve, reject) => {
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
    doc.end();
  });
}
