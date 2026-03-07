import { Workbook, Worksheet, Borders } from "exceljs";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
import { DocumentPdfDTO, DocumentPdfItem, DocumentPdfParty } from "./documentPdfRenderer";

function applyBoxBorder(sheet: Worksheet, startRow: number, startCol: number, endRow: number, endCol: number, style: 'thin' | 'medium' = 'medium') {
    for (let r = startRow; r <= endRow; r++) {
        for (let c = startCol; c <= endCol; c++) {
            const cell = sheet.getCell(r, c);
            const border: Partial<Borders> = cell.border ? { ...cell.border } : {};
            if (r === startRow) border.top = { style };
            if (r === endRow) border.bottom = { style };
            // For the overarching border, we only want left/right on the actual edges if it's not a full box
            // BUT since we pass the exact columns for boxes, this works generically.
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
            cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
        }
    }
}

export async function generateDocumentExcel(dto: DocumentPdfDTO): Promise<Buffer> {
    const workbook = new Workbook();

    const copyLabels = dto.copyLabels && dto.copyLabels.length > 0
        ? dto.copyLabels
        : [dto.copyLabel || "ORIGINAL"];

    for (const copyLabel of copyLabels) {
        let tabName = dto.title || "Export";
        if (copyLabels.length > 1) {
            tabName = `${tabName} - ${copyLabel}`;
        }
        const sheet = workbook.addWorksheet(tabName.substring(0, 31));

        // Fixed 11-column grid mirroring PDF content width
        // A=20, B=110, C=45, D=25, E=30, F=45, G=55, H=55, I=55, J=55, K=60 (Standard matching cw)

        // --- Header Section ---
        sheet.mergeCells("A1:K1");
        const titleCell = sheet.getCell("A1");
        titleCell.value = dto.title;
        titleCell.font = { bold: true, size: 10 };
        titleCell.alignment = { horizontal: "center", vertical: "middle" };
        applyBoxBorder(sheet, 1, 1, 1, 11, 'thin');

        sheet.getCell("K1").value = `${copyLabel} COPY`;
        sheet.getCell("K1").font = { bold: true, size: 9 };
        sheet.getCell("K1").alignment = { horizontal: "right" };

        sheet.mergeCells("A2:K2");
        const subtitleCell = sheet.getCell("A2");
        subtitleCell.value = dto.subtitle || "";
        subtitleCell.font = { size: 8 };
        subtitleCell.alignment = { horizontal: "center", vertical: "middle" };
        applyBoxBorder(sheet, 2, 1, 2, 11, 'thin');

        let currentRow = 3;

        // --- Company Info Section (Centered) ---
        const companyStartRow = currentRow;
        if (dto.company.logoUrl) {
            const fullPath = path.join(process.cwd(), dto.company.logoUrl);
            if (fs.existsSync(fullPath)) {
                const imageId = workbook.addImage({
                    base64: fs.readFileSync(fullPath).toString('base64'),
                    extension: 'png',
                });
                sheet.getRow(currentRow).height = 40;
                // Center conceptually - K is col 11. Center is col 6.
                sheet.addImage(imageId, {
                    tl: { col: 4.5, row: currentRow - 1 },
                    ext: { width: 140, height: 40 }
                });
                currentRow += 2;
            }
        }

        sheet.mergeCells(`A${currentRow}:K${currentRow}`);
        const addrCell = sheet.getCell(`A${currentRow}`);
        addrCell.value = `${dto.company.address}, ${dto.company.city}, ${dto.company.state} - ${dto.company.pincode}.`;
        addrCell.font = { size: 9 };
        addrCell.alignment = { horizontal: "center" };
        currentRow++;

        sheet.mergeCells(`A${currentRow}:K${currentRow}`);
        const contactCell = sheet.getCell(`A${currentRow}`);
        contactCell.value = `Phone No : ${dto.company.phone || '-'}  E-mail : ${dto.company.email || '-'}`;
        contactCell.font = { size: 9 };
        contactCell.alignment = { horizontal: "center" };
        currentRow++;

        applyBoxBorder(sheet, companyStartRow, 1, currentRow - 1, 11, 'thin');

        // --- IRN Section ---
        sheet.mergeCells(`A${currentRow}:K${currentRow}`);
        const sectionTitleCell = sheet.getCell(`A${currentRow}`);
        sectionTitleCell.value = dto.sectionTitle || "e-Service Invoice details";
        sectionTitleCell.font = { bold: true, size: 9 };
        sectionTitleCell.alignment = { horizontal: "center" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11, 'thin');
        currentRow++;

        const irnStartRow = currentRow;
        if (dto.irn) {
            sheet.getCell(`A${currentRow}`).value = "Ack No :";
            sheet.getCell(`A${currentRow}`).font = { bold: true, size: 9 };
            sheet.getCell(`B${currentRow}`).value = dto.irn.ackNumber || "-";
            sheet.getCell(`B${currentRow}`).font = { size: 9 };
            currentRow++;

            sheet.getCell(`A${currentRow}`).value = "Ack Date :";
            sheet.getCell(`A${currentRow}`).font = { bold: true, size: 9 };
            sheet.getCell(`B${currentRow}`).value = dto.irn.ackDate || "-";
            sheet.getCell(`B${currentRow}`).font = { size: 9 };
            currentRow++;

            sheet.getCell(`A${currentRow}`).value = "IRN No :";
            sheet.getCell(`A${currentRow}`).font = { bold: true, size: 9 };
            sheet.mergeCells(`B${currentRow}:J${currentRow + 1}`);
            sheet.getCell(`B${currentRow}`).value = dto.irn.irnNumber || "-";
            sheet.getCell(`B${currentRow}`).font = { size: 9 };
            sheet.getCell(`B${currentRow}`).alignment = { wrapText: true, vertical: "top" };

            // QR Code in Col K (last col)
            const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
            if (qrValue) {
                const qrDataUrl = await QRCode.toDataURL(qrValue);
                const base64Image = qrDataUrl.replace(/^data:image\/png;base64,/, "");
                const imageId = workbook.addImage({
                    base64: base64Image,
                    extension: 'png',
                });
                sheet.addImage(imageId, {
                    tl: { col: 10, row: irnStartRow },
                    ext: { width: 80, height: 80 }
                });
            }
        }
        currentRow = irnStartRow + 6;
        applyBoxBorder(sheet, irnStartRow, 1, currentRow - 1, 11, 'thin');

        // --- Metadata Grid (3 Columns) ---
        const metaStartRow = currentRow;
        const gridHeight = 4; // Matching row items

        // Setup Grid structure
        applyBoxBorder(sheet, metaStartRow, 1, metaStartRow + gridHeight - 1, 11, 'thin');
        sheet.getRow(metaStartRow).border = { bottom: { style: 'thin' } }; // Internal breaks

        // Help with Column Spacing for the 3-col meta view
        // Col 1: A-D, Col 2: E-G, Col 3: H-K

        // Col 1 Data
        let my = metaStartRow;
        const fontB = { bold: true, size: 8 };
        const fontN = { size: 8 };

        sheet.getCell(`A${my}`).value = "GSTIN No"; sheet.getCell(`A${my}`).font = fontB;
        sheet.getCell(`B${my}`).value = `: ${dto.company.gstin || '-'}`; sheet.getCell(`B${my}`).font = fontN;
        my++;
        sheet.getCell(`A${my}`).value = dto.invoiceNumber ? "Invoice No" : (dto.creditNoteNumber ? "Credit Note No" : "Document No");
        sheet.getCell(`A${my}`).font = fontB;
        sheet.getCell(`B${my}`).value = `: ${dto.invoiceNumber || dto.creditNoteNumber || dto.debitNoteNumber || '-'}`;
        sheet.getCell(`B${my}`).font = fontN;
        my++;
        sheet.getCell(`A${my}`).value = "P.O. No."; sheet.getCell(`A${my}`).font = fontB;
        sheet.getCell(`B${my}`).value = `: ${dto.poNumber || '-'}`; sheet.getCell(`B${my}`).font = fontN;
        my++;
        sheet.getCell(`A${my}`).value = "D.C. No."; sheet.getCell(`A${my}`).font = fontB;
        sheet.getCell(`B${my}`).value = `: -`; sheet.getCell(`B${my}`).font = fontN;

        // Col 2 Data
        my = metaStartRow;
        sheet.getCell(`E${my}`).value = "PAN No"; sheet.getCell(`E${my}`).font = fontB;
        sheet.getCell(`F${my}`).value = `: ${dto.company.pan || '-'}`; sheet.getCell(`F${my}`).font = fontN;
        my++;
        sheet.getCell(`E${my}`).value = "Date"; sheet.getCell(`E${my}`).font = fontB;
        sheet.getCell(`F${my}`).value = `: ${dto.invoiceDate || dto.creditNoteDate || dto.debitNoteDate || '-'}`;
        sheet.getCell(`F${my}`).font = fontN;
        my++;
        sheet.getCell(`E${my}`).value = "P.O. Date"; sheet.getCell(`E${my}`).font = fontB;
        sheet.getCell(`F${my}`).value = `: ${dto.poDate || '-'}`; sheet.getCell(`F${my}`).font = fontN;
        my++;
        sheet.getCell(`E${my}`).value = "D.C. Date"; sheet.getCell(`E${my}`).font = fontB;
        sheet.getCell(`F${my}`).value = `: -`; sheet.getCell(`F${my}`).font = fontN;

        // Col 3 Data
        my = metaStartRow;
        sheet.getCell(`H${my}`).value = "Range"; sheet.getCell(`H${my}`).font = fontB;
        sheet.getCell(`I${my}`).value = `: ${dto.company.gstRange || '-'}`; sheet.getCell(`I${my}`).font = fontN;
        my++;
        sheet.getCell(`H${my}`).value = "Division"; sheet.getCell(`H${my}`).font = fontB;
        sheet.getCell(`I${my}`).value = `: ${dto.company.gstDivision || '-'}`; sheet.getCell(`I${my}`).font = fontN;
        my++;
        sheet.getCell(`H${my}`).value = "Commissionerate"; sheet.getCell(`H${my}`).font = fontB;
        sheet.getCell(`I${my}`).value = `: ${dto.company.gstCommissionerate || '-'}`; sheet.getCell(`I${my}`).font = fontN;
        my++;
        sheet.getCell(`H${my}`).value = "Vehicle No"; sheet.getCell(`H${my}`).font = fontB;
        sheet.getCell(`I${my}`).value = `: -`; sheet.getCell(`I${my}`).font = fontN;

        currentRow = metaStartRow + gridHeight;

        // --- Buyer / Consignee Section ---
        sheet.mergeCells(`A${currentRow}:F${currentRow}`);
        sheet.getCell(`A${currentRow}`).value = "Details of Buyer(Bill To)";
        sheet.getCell(`A${currentRow}`).font = fontB;
        sheet.getCell(`A${currentRow}`).alignment = { horizontal: "center" };

        sheet.mergeCells(`G${currentRow}:K${currentRow}`);
        sheet.getCell(`G${currentRow}`).value = "Details of Consignee (Ship to)";
        sheet.getCell(`G${currentRow}`).font = fontB;
        sheet.getCell(`G${currentRow}`).alignment = { horizontal: "center" };
        applyBoxBorder(sheet, currentRow, 1, currentRow, 11, 'thin');
        currentRow++;

        const partyStartRow = currentRow;
        const renderExcelParty = (party: DocumentPdfParty | undefined, col: string, nameCol: string) => {
            if (!party) return;
            let py = partyStartRow;
            sheet.getCell(`${col}${py}`).value = "Name"; sheet.getCell(`${col}${py}`).font = fontB;
            sheet.getCell(`${nameCol}${py}`).value = `: ${party.name}`; sheet.getCell(`${nameCol}${py}`).font = fontN;
            py++;
            sheet.getCell(`${col}${py}`).value = "Address"; sheet.getCell(`${col}${py}`).font = fontB;
            sheet.getCell(`${nameCol}${py}`).value = `: ${party.address}, ${party.city}`; sheet.getCell(`${nameCol}${py}`).font = fontN;
            sheet.getCell(`${nameCol}${py}`).alignment = { wrapText: true };
            py++;
            sheet.getCell(`${col}${py}`).value = "State"; sheet.getCell(`${col}${py}`).font = fontB;
            sheet.getCell(`${nameCol}${py}`).value = `: ${party.state} (Code: ${party.stateCode})`; sheet.getCell(`${nameCol}${py}`).font = fontN;
            py++;
            sheet.getCell(`${col}${py}`).value = "GSTIN No"; sheet.getCell(`${col}${py}`).font = fontB;
            sheet.getCell(`${nameCol}${py}`).value = `: ${party.gstin}`; sheet.getCell(`${nameCol}${py}`).font = fontN;
        };

        renderExcelParty(dto.buyer, 'A', 'B');
        renderExcelParty(dto.consignee || dto.buyer, 'G', 'H');

        currentRow = partyStartRow + 5;
        applyBoxBorder(sheet, partyStartRow - 1, 1, currentRow - 1, 11, 'thin');
        sheet.getRow(partyStartRow - 1).border = { bottom: { style: 'thin' } };

        // --- Items Table ---
        const showQuantityColumn = !dto.hideQuantityColumn;
        const headers = showQuantityColumn
            ? ["Sl No.", "Item Description", "HSN/SAC Code", "Qty", "Unit", "Price", "Taxable Value", "CGST", "SGST", "IGST", "Total"]
            : ["Sl No.", "Item Description", "HSN/SAC Code", "Unit", "Taxable Value", "CGST", "SGST", "IGST", "Total"];

        const headerRow = sheet.getRow(currentRow);
        headerRow.values = headers;
        headerRow.font = fontB;
        headerRow.alignment = { horizontal: "center" };
        applyGridBorder(sheet, currentRow, 1, currentRow, headers.length);
        currentRow++;

        const tableStartRow = currentRow;
        dto.items.forEach((item, idx) => {
            const row = sheet.getRow(currentRow);
            const cgst = item.cgstAmount ?? (item.taxableAmount * item.cgstRate / 100);
            const sgst = item.sgstAmount ?? (item.taxableAmount * item.sgstRate / 100);
            const igst = item.igstAmount ?? (item.taxableAmount * item.igstRate / 100);
            const total = item.totalAmount ?? (item.taxableAmount + cgst + sgst + igst);

            const rowVals = showQuantityColumn
                ? [idx + 1, item.description, item.hsnSac, item.quantity, item.unit, item.rate, item.taxableAmount, cgst, sgst, igst, total]
                : [idx + 1, item.description, item.hsnSac, item.unit, item.taxableAmount, cgst, sgst, igst, total];

            row.values = rowVals;
            row.font = fontN;
            currentRow++;
        });

        // Fill empty rows to mimic PDF table height if needed
        const minRows = 10;
        const itemsFilled = dto.items.length;
        if (itemsFilled < minRows) {
            for (let i = itemsFilled; i < minRows; i++) {
                currentRow++;
            }
        }

        applyGridBorder(sheet, tableStartRow - 1, 1, currentRow - 1, headers.length);

        // --- Totals ---
        const totalTaxable = dto.items.reduce((sum, it) => sum + Number(it.taxableAmount || 0), 0);
        const totalCgst = dto.items.reduce((sum, it) => sum + (it.cgstAmount ?? (it.taxableAmount * it.cgstRate / 100)), 0);
        const totalSgst = dto.items.reduce((sum, it) => sum + (it.sgstAmount ?? (it.taxableAmount * it.sgstRate / 100)), 0);
        const totalIgst = dto.items.reduce((sum, it) => sum + (it.igstAmount ?? (it.taxableAmount * it.igstRate / 100)), 0);
        const grandTotal = dto.items.reduce((sum, it) => {
            const cgst = it.cgstAmount ?? (it.taxableAmount * it.cgstRate / 100);
            const sgst = it.sgstAmount ?? (it.taxableAmount * it.sgstRate / 100);
            const igst = it.igstAmount ?? (it.taxableAmount * it.igstRate / 100);
            return sum + it.taxableAmount + cgst + sgst + igst;
        }, 0);

        // Word Boxes
        sheet.mergeCells(`A${currentRow}:G${currentRow}`);
        sheet.getCell(`A${currentRow}`).value = "Tax Payable (In Words) :";
        sheet.getCell(`A${currentRow}`).font = fontB;

        const summaryStartCol = showQuantityColumn ? 8 : 6;
        sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).value = "Taxable Value";
        sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).alignment = { horizontal: "right" };
        sheet.getCell(`K${currentRow}`).value = totalTaxable;
        sheet.getCell(`K${currentRow}`).font = fontB;
        currentRow++;

        sheet.mergeCells(`A${currentRow}:G${currentRow + 1}`);
        sheet.getCell(`A${currentRow}`).value = ` : ${dto.amountInWords || ''}`; // Use explicit amount in words if provided
        sheet.getCell(`A${currentRow}`).font = fontN;
        sheet.getCell(`A${currentRow}`).alignment = { wrapText: true, vertical: "top" };

        if (totalIgst > 0) {
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).value = "IGST Total";
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).alignment = { horizontal: "right" };
            sheet.getCell(`K${currentRow}`).value = totalIgst;
            currentRow++;
        } else {
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).value = "CGST Total";
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).alignment = { horizontal: "right" };
            sheet.getCell(`K${currentRow}`).value = totalCgst;
            currentRow++;
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).value = "SGST Total";
            sheet.getCell(`${String.fromCharCode(64 + summaryStartCol)}${currentRow}`).alignment = { horizontal: "right" };
            sheet.getCell(`K${currentRow}`).value = totalSgst;
            currentRow++;
        }

        sheet.mergeCells(`A${currentRow}:G${currentRow}`);
        sheet.getCell(`A${currentRow}`).value = "Invoice Total";
        sheet.getCell(`A${currentRow}`).font = fontB;
        sheet.getCell(`A${currentRow}`).alignment = { horizontal: "right" };

        sheet.getCell(`K${currentRow}`).value = dto.displayTotalAmount ?? grandTotal;
        sheet.getCell(`K${currentRow}`).font = fontB;
        currentRow++;

        applyBoxBorder(sheet, currentRow - 4, 1, currentRow - 1, 11, 'thin');

        // --- Terms & Signature Footer ---
        const footerStartRow = currentRow + 1;
        sheet.mergeCells(`A${footerStartRow}:F${footerStartRow + 5}`);
        const termsCell = sheet.getCell(`A${footerStartRow}`);
        termsCell.value = "Terms & Conditions:\n1. All disputes subject to Bangalore Jurisdiction.\n2. Interest @24% p.a. charged if not paid on due date.\n3. Certified that particulars are true and correct.";
        termsCell.font = { size: 7 };
        termsCell.alignment = { wrapText: true, vertical: "top" };

        sheet.mergeCells(`G${footerStartRow}:K${footerStartRow}`);
        sheet.getCell(`G${footerStartRow}`).value = "For GG Instruments Pvt Ltd";
        sheet.getCell(`G${footerStartRow}`).font = fontB;
        sheet.getCell(`G${footerStartRow}`).alignment = { horizontal: "right" };

        currentRow = footerStartRow + 2;
        sheet.getCell(`G${currentRow}`).value = "Prepared by"; sheet.getCell(`G${currentRow}`).font = fontN;
        sheet.getCell(`I${currentRow}`).value = "Checked by"; sheet.getCell(`I${currentRow}`).font = fontN;

        currentRow = footerStartRow + 5;
        sheet.getCell(`A${currentRow}`).value = "Receiver's signature with seal";
        sheet.getCell(`A${currentRow}`).font = fontN;
        sheet.getCell(`A${currentRow}`).alignment = { horizontal: "center" };

        sheet.getCell(`G${currentRow}`).value = "Authorised Signatory";
        sheet.getCell(`G${currentRow}`).font = fontN;
        sheet.getCell(`G${currentRow}`).alignment = { horizontal: "right" };

        applyBoxBorder(sheet, footerStartRow, 1, footerStartRow + 5, 11, 'thin');

        // Column Widths matching PDF CW ratios approximately
        const widths = [4, 40, 15, 8, 8, 12, 15, 12, 12, 12, 15];
        sheet.columns.forEach((col, idx) => {
            col.width = widths[idx] || 10;
        });

    }

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
}
