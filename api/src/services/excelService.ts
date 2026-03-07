import { Workbook, Worksheet, Borders, Alignment, Font } from "exceljs";
import QRCode from "qrcode";
import fs from "node:fs";
import path from "node:path";
import { DocumentPdfDTO, DocumentPdfItem, DocumentPdfParty } from "./documentPdfRenderer";
import { amountToWords } from "../utils/amountToWords";

const rupee = (value: number) =>
    Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const text = (val: string | number | string[] | null | undefined, fallback = "-") =>
    String(val ?? "").trim() || fallback;

async function loadLogoBuffer(logoUrl?: string): Promise<Buffer | null> {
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
                console.error("Excel: Failed to fetch logo from URL:", logoUrl, e);
            }
        } else if (!logoUrl.startsWith("data:")) {
            const resolved = path.isAbsolute(logoUrl) ? logoUrl : path.resolve(logoUrl);
            if (fs.existsSync(resolved)) return fs.readFileSync(resolved);
            const resolvedRelative = path.resolve(process.cwd(), logoUrl);
            if (fs.existsSync(resolvedRelative)) return fs.readFileSync(resolvedRelative);
        }
    }

    for (const p of potentialPaths) {
        if (fs.existsSync(p)) return fs.readFileSync(p);
    }
    return null;
}

function applyBoxBorder(sheet: Worksheet, startRow: number, startCol: number, endRow: number, endCol: number, style: 'thin' | 'medium' = 'thin') {
    for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
            const cell = sheet.getCell(r, c);
            const border: Partial<Borders> = cell.border ? { ...cell.border } : {};
            if (r === startRow) border.top = { style };
            if (r === endRow) border.bottom = { style };
            if (c === startCol) border.left = { style };
            if (c === endCol) border.right = { style };
            cell.border = border as Borders;
        }
    }
}

function applyGridBorder(sheet: Worksheet, startRow: number, startCol: number, endRow: number, endCol: number) {
    for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
            const cell = sheet.getCell(r, c);
            cell.border = {
                top: { style: "thin" },
                left: { style: "thin" },
                bottom: { style: "thin" },
                right: { style: "thin" }
            };
        }
    }
}

export async function generateDocumentExcel(dto: DocumentPdfDTO): Promise<Buffer> {
    const workbook = new Workbook();
    const logoBuffer = await loadLogoBuffer(dto.company.logoUrl);

    const copyLabels = dto.copyLabels && dto.copyLabels.length > 0
        ? dto.copyLabels
        : [dto.copyLabel || "ORIGINAL"];

    for (const copyLabel of copyLabels) {
        let tabName = dto.title || "Export";
        if (copyLabels.length > 1) {
            tabName = `${tabName} - ${copyLabel}`;
        }
        const sheet = workbook.addWorksheet(tabName.substring(0, 31));

        // Column Widths matching PDF ratios approximately
        const widths = [4, 42, 16, 8, 8, 12, 16, 14, 14, 14, 16];
        sheet.columns = widths.map(w => ({ width: w }));

        let currentRow = 1;

        // --- Header Section ---
        sheet.mergeCells(currentRow, 1, currentRow, 11);
        const titleCell = sheet.getCell(currentRow, 1);
        titleCell.value = dto.title;
        titleCell.font = { bold: true, size: 10 };
        titleCell.alignment = { horizontal: "center", vertical: "middle" };
        sheet.getCell(currentRow, 11).value = `${copyLabel} COPY`;
        sheet.getCell(currentRow, 11).font = { bold: true, size: 9 };
        sheet.getCell(currentRow, 11).alignment = { horizontal: "right" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11);
        currentRow++;

        sheet.mergeCells(currentRow, 1, currentRow, 11);
        const subtitleCell = sheet.getCell(currentRow, 1);
        subtitleCell.value = dto.subtitle || "";
        subtitleCell.font = { size: 8 };
        subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11);
        currentRow++;

        // --- Company Info Section ---
        const companyStartRow = currentRow;
        sheet.getRow(currentRow).height = 45;
        if (logoBuffer) {
            const imageId = workbook.addImage({
                buffer: logoBuffer as any,
                extension: 'png',
            });
            sheet.addImage(imageId, {
                tl: { col: 4.5, row: currentRow - 1 },
                ext: { width: 140, height: 40 }
            });
        }
        currentRow++;

        sheet.mergeCells(currentRow, 1, currentRow, 11);
        const addrCell = sheet.getCell(currentRow, 1);
        addrCell.value = `${dto.company.address}, ${dto.company.city}, ${dto.company.state} - ${dto.company.pincode}.`;
        addrCell.font = { size: 9 };
        addrCell.alignment = { horizontal: "center" };
        currentRow++;

        sheet.mergeCells(currentRow, 1, currentRow, 11);
        const contactCell = sheet.getCell(currentRow, 1);
        contactCell.value = `Phone No : ${text(dto.company.phone)}  E-mail : ${text(dto.company.email)}`;
        contactCell.font = { size: 9 };
        contactCell.alignment = { horizontal: "center" };
        currentRow++;
        applyBoxBorder(sheet, companyStartRow, 1, currentRow - 1, 11);

        // --- Section Title ---
        sheet.mergeCells(currentRow, 1, currentRow, 11);
        const secTitleCell = sheet.getCell(currentRow, 1);
        secTitleCell.value = dto.sectionTitle || "e-Service Invoice details";
        secTitleCell.font = { bold: true, size: 9 };
        secTitleCell.alignment = { horizontal: "center" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11);
        currentRow++;

        // --- IRN Section ---
        const irnStartRow = currentRow;
        if (dto.irn) {
            sheet.getCell(currentRow, 1).value = "Ack No :";
            sheet.getCell(currentRow, 1).font = { bold: true, size: 9 };
            sheet.getCell(currentRow, 2).value = text(dto.irn.ackNumber);
            sheet.getCell(currentRow, 2).font = { size: 9 };
            currentRow++;

            sheet.getCell(currentRow, 1).value = "Ack Date :";
            sheet.getCell(currentRow, 1).font = { bold: true, size: 9 };
            sheet.getCell(currentRow, 2).value = text(dto.irn.ackDate);
            sheet.getCell(currentRow, 2).font = { size: 9 };
            currentRow++;

            sheet.getCell(currentRow, 1).value = "IRN No :";
            sheet.getCell(currentRow, 1).font = { bold: true, size: 9 };
            sheet.mergeCells(currentRow, 2, currentRow + 1, 9);
            const irnNoCell = sheet.getCell(currentRow, 2);
            irnNoCell.value = text(dto.irn.irnNumber);
            irnNoCell.font = { size: 9 };
            irnNoCell.alignment = { wrapText: true, vertical: "top" };

            const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
            if (qrValue) {
                const qrDataUrl = await QRCode.toDataURL(qrValue);
                const qrBuffer = Buffer.from(qrDataUrl.replace(/^data:image\/png;base64,/, ""), "base64");
                const imageId = workbook.addImage({
                    buffer: qrBuffer as any,
                    extension: 'png',
                });
                sheet.addImage(imageId, {
                    tl: { col: 9.8, row: irnStartRow - 0.2 },
                    ext: { width: 65, height: 65 }
                });
            }
        }
        currentRow = irnStartRow + 4;
        applyBoxBorder(sheet, irnStartRow, 1, currentRow - 1, 11);

        // --- Metadata Grid ---
        const metaStartRow = currentRow;
        const fontB: Partial<Font> = { bold: true, size: 8 };
        const fontN: Partial<Font> = { size: 8 };

        const docNoItem = dto.documentInfoLeft.find(i => /Invoice No|Credit Note No|Debit Note No|Credit Invoice No|Debit Invoice No/i.test(i.label))
            || dto.documentInfoLeft.find(i => i.label.includes("No"));
        const docNoLabel = docNoItem ? docNoItem.label : "Invoice No";
        const docNoValue = docNoItem ? docNoItem.value : (dto.invoiceNumber || "-");

        const poNoItem = dto.documentInfoLeft.find(i => /P\.?\s*O\.?\s*(No\.?|Number)/i.test(i.label)) || dto.documentInfoLeft.find(i => /PO/i.test(i.label));
        const poNoValue = poNoItem ? poNoItem.value : (dto.poNumber || "-");

        const dateItem = dto.documentInfoRight.find(i => i.label === "Date") || dto.documentInfoLeft.find(i => i.label === "Date");
        const dateValue = dateItem ? dateItem.value : (dto.invoiceDate || "-");

        const poDateItem = dto.documentInfoRight.find(i => /P\.?\s*O\.?\s*Date/i.test(i.label));
        const poDateValue = poDateItem ? poDateItem.value : (dto.poDate || "-");

        const gridRows = [
            ["GSTIN No", `: ${text(dto.company.gstin)}`, "PAN No", `: ${text(dto.company.pan)}`, "Range", `: ${text(dto.company.gstRange)}`],
            [docNoLabel, `: ${text(docNoValue)}`, "Date", `: ${text(dateValue)}`, "Division", `: ${text(dto.company.gstDivision)}`],
            ["P.O. No.", `: ${text(poNoValue)}`, "P.O. Date", `: ${text(poDateValue)}`, "Commissionerate", `: ${text(dto.company.gstCommissionerate)}`],
            ["D.C. No.", ": -", "D.C. Date", ": -", "Vehicle No", ": -"],
            ["", "", "", "", "E Way Bill No", ": -"]
        ];

        gridRows.forEach((row, rIdx) => {
            const rowIdx = metaStartRow + rIdx;
            sheet.getCell(rowIdx, 1).value = row[0]; sheet.getCell(rowIdx, 1).font = fontB;
            sheet.getCell(rowIdx, 2).value = row[1]; sheet.getCell(rowIdx, 2).font = fontN;

            sheet.getCell(rowIdx, 5).value = row[2]; sheet.getCell(rowIdx, 5).font = fontB;
            sheet.getCell(rowIdx, 6).value = row[3]; sheet.getCell(rowIdx, 6).font = fontN;

            sheet.getCell(rowIdx, 8).value = row[4]; sheet.getCell(rowIdx, 8).font = fontB;
            sheet.getCell(rowIdx, 9).value = row[5]; sheet.getCell(rowIdx, 9).font = fontN;
        });

        applyBoxBorder(sheet, metaStartRow, 1, metaStartRow + gridRows.length - 1, 11);
        currentRow = metaStartRow + gridRows.length;

        // --- Buyer / Consignee ---
        sheet.mergeCells(currentRow, 1, currentRow, 6);
        const buyerHeader = sheet.getCell(currentRow, 1);
        buyerHeader.value = "Details of Buyer(Bill To)";
        buyerHeader.font = fontB;
        buyerHeader.alignment = { horizontal: "center" };

        sheet.mergeCells(currentRow, 7, currentRow, 11);
        const consHeader = sheet.getCell(currentRow, 7);
        consHeader.value = "Details of Consignee (Ship to)";
        consHeader.font = fontB;
        consHeader.alignment = { horizontal: "center" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11);
        currentRow++;

        const partyStartRow = currentRow;
        const renderParty = (party: DocumentPdfParty | undefined, baseCol: number) => {
            if (!party) return;
            let py = partyStartRow;
            sheet.getCell(py, baseCol).value = "Name"; sheet.getCell(py, baseCol).font = fontB;
            sheet.getCell(py, baseCol + 1).value = `: ${party.name}`; sheet.getCell(py, baseCol + 1).font = fontN;
            py++;
            sheet.getCell(py, baseCol).value = "Address"; sheet.getCell(py, baseCol).font = fontB;
            sheet.mergeCells(py, baseCol + 1, py + 1, baseCol + 4);
            const addrCell = sheet.getCell(py, baseCol + 1);
            addrCell.value = `: ${text(party.address)}, ${text(party.city)}`;
            addrCell.font = fontN;
            addrCell.alignment = { wrapText: true, vertical: "top" };
            py += 2;
            sheet.getCell(py, baseCol).value = "State"; sheet.getCell(py, baseCol).font = fontB;
            sheet.getCell(py, baseCol + 1).value = `: ${text(party.state)}`; sheet.getCell(py, baseCol + 1).font = fontN;
            sheet.getCell(py, baseCol + 3).value = "State Code"; sheet.getCell(py, baseCol + 3).font = fontB;
            sheet.getCell(py, baseCol + 4).value = `: ${text(party.stateCode)}`; sheet.getCell(py, baseCol + 4).font = fontN;
            py++;
            sheet.getCell(py, baseCol).value = "GSTIN No"; sheet.getCell(py, baseCol).font = fontB;
            sheet.getCell(py, baseCol + 1).value = `: ${text(party.gstin)}`; sheet.getCell(py, baseCol + 1).font = fontN;
        };

        renderParty(dto.buyer, 1);
        renderParty(dto.consignee || dto.buyer, 7);
        currentRow = partyStartRow + 5;
        applyBoxBorder(sheet, partyStartRow, 1, currentRow - 1, 11);

        // --- Items Table ---
        const showQuantityColumn = !dto.hideQuantityColumn;
        const primaryTaxItem = dto.items.find((it) => Number(it.taxableAmount || 0) > 0) || dto.items[0];
        const fmtRate = (rate: number | undefined) => {
            const n = Number(rate || 0);
            return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
        };

        const headers = showQuantityColumn
            ? ["Sl No.", "Item Description", "HSN/SAC Code", "Qty", "Unit", "Price", "Taxable Value", `CGST @ ${fmtRate(primaryTaxItem?.cgstRate)}%`, `SGST @ ${fmtRate(primaryTaxItem?.sgstRate)}%`, `IGST @ ${fmtRate(primaryTaxItem?.igstRate)}%`, "Total"]
            : ["Sl No.", "Item Description", "HSN/SAC Code", "Unit", "Taxable Value", `CGST @ ${fmtRate(primaryTaxItem?.cgstRate)}%`, `SGST @ ${fmtRate(primaryTaxItem?.sgstRate)}%`, `IGST @ ${fmtRate(primaryTaxItem?.igstRate)}%`, "Total"];

        const headerRow = sheet.getRow(currentRow);
        headerRow.values = headers;
        headerRow.font = fontB;
        headerRow.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
        headerRow.height = 30;
        applyGridBorder(sheet, currentRow, 1, currentRow, headers.length);
        currentRow++;

        const tableStartRow = currentRow;
        const items = dto.items.length > 0 ? dto.items : [{ description: "-", hsnSac: "-", quantity: 0, unit: "-", rate: 0, taxableAmount: 0, cgstRate: 0, sgstRate: 0, igstRate: 0 }];

        items.forEach((item, idx) => {
            const row = sheet.getRow(currentRow);
            const cgst = item.cgstAmount ?? (item.taxableAmount * (item.cgstRate / 100));
            const sgst = item.sgstAmount ?? (item.taxableAmount * (item.sgstRate / 100));
            const igst = item.igstAmount ?? (item.taxableAmount * (item.igstRate / 100));
            const total = item.totalAmount ?? (item.taxableAmount + cgst + sgst + igst);

            const vals = showQuantityColumn
                ? [idx + 1, item.description, item.hsnSac, item.quantity, item.unit, item.rate, item.taxableAmount, cgst, sgst, igst, total]
                : [idx + 1, item.description, item.hsnSac, item.unit, item.taxableAmount, cgst, sgst, igst, total];

            row.values = vals;
            row.font = fontN;
            row.alignment = { vertical: "top", wrapText: true };
            currentRow++;
        });

        const minTableRows = 12;
        while (currentRow < tableStartRow + minTableRows) {
            currentRow++;
        }
        applyGridBorder(sheet, tableStartRow, 1, currentRow - 1, headers.length);

        // --- Summary & Totals ---
        const totTaxable = items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
        const totCgst = items.reduce((sum, it) => sum + (it.cgstAmount ?? (it.taxableAmount * (it.cgstRate / 100))), 0);
        const totSgst = items.reduce((sum, it) => sum + (it.sgstAmount ?? (it.taxableAmount * (it.sgstRate / 100))), 0);
        const totIgst = items.reduce((sum, it) => sum + (it.igstAmount ?? (it.taxableAmount * (it.igstRate / 100))), 0);
        const totalTaxAmount = totCgst + totSgst + totIgst;
        const grandTot = items.reduce((sum, it) => sum + (it.totalAmount ?? (it.taxableAmount + (it.cgstAmount ?? (it.taxableAmount * (it.cgstRate / 100))) + (it.sgstAmount ?? (it.taxableAmount * (it.sgstRate / 100))) + (it.igstAmount ?? (it.taxableAmount * (it.igstRate / 100))))), 0);
        const invoiceTotalDisplay = dto.displayTotalAmount ?? grandTot;

        const summaryStartCol = showQuantityColumn ? 7 : 6;
        const wordsWidthCols = summaryStartCol - 1;

        // Tax Words Box
        const taxStartRow = currentRow;
        const taxSummaryRows = (totIgst > 0) ? 3 : 4;

        sheet.mergeCells(taxStartRow, 1, taxStartRow + taxSummaryRows - 1, wordsWidthCols);
        const taxWordsCell = sheet.getCell(taxStartRow, 1);
        taxWordsCell.value = `Tax Payable (In Words) : ${amountToWords(totalTaxAmount)}`;
        taxWordsCell.font = fontN;
        taxWordsCell.alignment = { wrapText: true, vertical: "top" };

        const renderSummaryRow = (label: string, value: number, isBold = false) => {
            sheet.mergeCells(currentRow, summaryStartCol, currentRow, 10);
            const lbl = sheet.getCell(currentRow, summaryStartCol);
            lbl.value = label; lbl.font = isBold ? fontB : fontN;
            lbl.alignment = { horizontal: "right" };
            const v = sheet.getCell(currentRow, 11);
            v.value = value; v.font = fontB;
            v.alignment = { horizontal: "center" };
            currentRow++;
        };

        renderSummaryRow("Taxable Value", totTaxable);
        if (totIgst > 0) {
            renderSummaryRow(`IGST TOTAL @ ${fmtRate(primaryTaxItem?.igstRate)}%`, totIgst);
        } else {
            renderSummaryRow(`CGST TOTAL @ ${fmtRate(primaryTaxItem?.cgstRate)}%`, totCgst);
            renderSummaryRow(`SGST TOTAL @ ${fmtRate(primaryTaxItem?.sgstRate)}%`, totSgst);
        }
        renderSummaryRow("Total GST (CGST + SGST)", totalTaxAmount);
        applyBoxBorder(sheet, taxStartRow, 1, currentRow - 1, 11);

        // Invoice Word Box
        sheet.mergeCells(currentRow, 1, currentRow + 1, wordsWidthCols);
        const invWordsCell = sheet.getCell(currentRow, 1);
        invWordsCell.value = `Invoice Value (In Words) : ${dto.amountInWords || amountToWords(invoiceTotalDisplay)}`;
        invWordsCell.font = fontN;
        invWordsCell.alignment = { wrapText: true, vertical: "top" };

        sheet.mergeCells(currentRow, summaryStartCol, currentRow + 1, 10);
        const invTotLbl = sheet.getCell(currentRow, summaryStartCol);
        invTotLbl.value = "Invoice Total"; invTotLbl.font = fontB;
        invTotLbl.alignment = { horizontal: "right", vertical: "middle" };
        const invTotVal = sheet.getCell(currentRow, 11);
        invTotVal.value = invoiceTotalDisplay; invTotVal.font = fontB;
        invTotVal.alignment = { horizontal: "center", vertical: "middle" };
        applyBoxBorder(sheet, currentRow, 1, currentRow + 1, 11);
        currentRow += 2;

        // --- Footer ---
        const footerStartRow = currentRow;
        sheet.mergeCells(currentRow, 1, currentRow + 3, 6);
        const footerNote = sheet.getCell(currentRow, 1);
        footerNote.value = "Terms & Conditions :\n1. All disputes subject to Bangalore Jurisdiction only.\n2. No Claim for damage of goods will be Considered unless made within 24 hours from receipt of goods.\n3. Interest @24% per annum will be charged, if not paid on due date.\n4. certified that the particulars given above are true and correct.";
        footerNote.font = { size: 6.5 };
        footerNote.alignment = { wrapText: true, vertical: "top" };

        sheet.mergeCells(currentRow, 7, currentRow, 11);
        const companySignHeader = sheet.getCell(currentRow, 7);
        companySignHeader.value = "For GG Instruments Pvt Ltd";
        companySignHeader.font = fontB;
        companySignHeader.alignment = { horizontal: "right" };
        currentRow++;

        sheet.getCell(currentRow, 7).value = "Prepared by"; sheet.getCell(currentRow, 7).font = fontN;
        sheet.getCell(currentRow, 9).value = "Checked by"; sheet.getCell(currentRow, 9).font = fontN;
        currentRow += 3;

        sheet.mergeCells(currentRow, 1, currentRow, 6);
        const recSign = sheet.getCell(currentRow, 1);
        recSign.value = "Receiver's signature with seal";
        recSign.font = fontN;
        recSign.alignment = { horizontal: "center" };

        sheet.mergeCells(currentRow, 7, currentRow, 11);
        const authSign = sheet.getCell(currentRow, 7);
        authSign.value = "Authorised Signatory";
        authSign.font = fontN;
        authSign.alignment = { horizontal: "right" };

        applyBoxBorder(sheet, footerStartRow, 1, currentRow, 11);
    }

    // --- Extra Tables Support (Travel Details) ---
    if (dto.extraTables && dto.extraTables.length > 0) {
        const extraSheet = workbook.addWorksheet("Travel Details");
        let er = 1;
        dto.extraTables.forEach((table) => {
            if (table.title) {
                extraSheet.mergeCells(er, 1, er, table.columns.length);
                const tCell = extraSheet.getCell(er, 1);
                tCell.value = table.title;
                tCell.font = { bold: true, size: 10 };
                tCell.alignment = { horizontal: "center" };
                er++;
            }

            const headerRow = extraSheet.getRow(er);
            headerRow.values = table.columns;
            headerRow.font = { bold: true, size: 8 };
            headerRow.alignment = { horizontal: "center" };
            applyGridBorder(extraSheet, er, 1, er, table.columns.length);
            er++;

            table.rows.forEach((row) => {
                const dataRow = extraSheet.getRow(er);
                dataRow.values = row;
                dataRow.font = { size: 8 };
                applyGridBorder(extraSheet, er, 1, er, table.columns.length);
                er++;
            });
            er += 2;
        });

        // Auto-fit columns for extra tables
        extraSheet.columns.forEach(col => { col.width = 18; });
    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer) as Buffer;
}
