import { Workbook, Worksheet, Borders } from "exceljs";
import QRCode from "qrcode";
import fs from "fs";
import path from "path";
import { DocumentPdfDTO, DocumentPdfItem } from "./documentPdfRenderer";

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

    // Use the same copy labels as the PDF (Original, Duplicate, etc.)
    const copyLabels = dto.copyLabels && dto.copyLabels.length > 0
        ? dto.copyLabels
        : [dto.copyLabel || "ORIGINAL"];

    for (const copyLabel of copyLabels) {
        // Name the tab based on the title and copy label
        let tabName = dto.title || "Export";
        if (copyLabels.length > 1) {
            tabName = `${tabName} - ${copyLabel}`;
        }
        // Excel worksheet names can't exceed 31 chars
        const sheet = workbook.addWorksheet(tabName.substring(0, 31));

        // Title
        sheet.mergeCells("A1:K1");
        const titleCell = sheet.getCell("A1");
        // Center the title normally
        titleCell.value = dto.title;
        titleCell.font = { bold: true, size: 14 };
        titleCell.alignment = { horizontal: "center" };

        // Copy Label indicator in top right
        sheet.getCell("K1").value = `${copyLabel} COPY`;
        sheet.getCell("K1").font = { bold: true, size: 10 };
        sheet.getCell("K1").alignment = { horizontal: "right" };

        // Subtitle
        sheet.mergeCells("A2:K2");
        const subtitleCell = sheet.getCell("A2");
        subtitleCell.value = dto.subtitle || "";
        subtitleCell.font = { italic: true };
        subtitleCell.alignment = { horizontal: "center" };

        let currentRow = 4;
        const documentStartRow = 1;

        // --- Logo and Centered Address Block ---
        if (dto.company.logoUrl) {
            const fullPath = path.join(process.cwd(), dto.company.logoUrl);
            if (fs.existsSync(fullPath)) {
                const imageId = workbook.addImage({
                    base64: fs.readFileSync(fullPath).toString('base64'),
                    extension: 'png',
                });
                sheet.getRow(currentRow).height = 45; // Make room for logo
                sheet.addImage(imageId, {
                    tl: { col: 4.5, row: currentRow - 1 }, // Centered horizontally
                    ext: { width: 140, height: 40 }
                });
                currentRow++;
            }
        }

        sheet.mergeCells(`A${currentRow}:K${currentRow}`);
        const addrCell = sheet.getCell(`A${currentRow}`);
        addrCell.value = `${dto.company.address}, ${dto.company.city}, ${dto.company.state} - ${dto.company.pincode}.`;
        addrCell.font = { size: 9 };
        addrCell.alignment = { horizontal: "center" };
        currentRow++;

        if (dto.company.phone || dto.company.email) {
            sheet.mergeCells(`A${currentRow}:K${currentRow}`);
            const contactCell = sheet.getCell(`A${currentRow}`);
            contactCell.value = `Phone No : ${dto.company.phone || ''}  E-mail : ${dto.company.email || ''}`;
            contactCell.font = { size: 9 };
            contactCell.alignment = { horizontal: "center" };
            currentRow++;
        }

        // Outer header border just to group the top section neatly like PDF
        applyBoxBorder(sheet, 1, 1, currentRow - 1, 11, 'medium');
        currentRow++; // 1 row gap

        // --- IRN Details ---
        if (dto.irn) {
            const irnStartRow = currentRow;
            sheet.getCell(`A${currentRow}`).value = "e-Invoice Details";
            sheet.getCell(`A${currentRow}`).font = { bold: true };
            currentRow++;

            sheet.getCell(`A${currentRow}`).value = "Ack No:";
            sheet.getCell(`B${currentRow}`).value = dto.irn.ackNumber;

            sheet.getCell(`H${currentRow}`).value = "Ack Date:";
            sheet.getCell(`I${currentRow}`).value = dto.irn.ackDate;
            currentRow++;

            sheet.getCell(`A${currentRow}`).value = "IRN No:";
            sheet.getCell(`B${currentRow}`).value = dto.irn.irnNumber;

            // Embed QR Code
            const qrValue = dto.irn.signedQr || dto.irn.irnNumber;
            if (qrValue) {
                const qrDataUrl = await QRCode.toDataURL(qrValue);
                const base64Image = qrDataUrl.replace(/^data:image\/png;base64,/, "");
                const imageId = workbook.addImage({
                    base64: base64Image,
                    extension: 'png',
                });
                sheet.addImage(imageId, {
                    tl: { col: 10, row: irnStartRow }, // K column
                    ext: { width: 110, height: 110 }
                });
            }

            applyBoxBorder(sheet, irnStartRow, 1, Math.max(currentRow, irnStartRow + 6), 11, 'medium');
            currentRow = Math.max(currentRow, irnStartRow + 7) + 1; // 1 row gap
        }

        // --- Company Info vs Document Info ---
        const docInfoStartRow = currentRow;
        sheet.getCell(`A${currentRow}`).value = "FROM:";
        sheet.getCell(`A${currentRow}`).font = { bold: true };
        sheet.getCell(`B${currentRow}`).value = dto.company.legalName || dto.company.name;

        sheet.getCell(`H${currentRow}`).value = "DOCUMENT INFO:";
        sheet.getCell(`H${currentRow}`).font = { bold: true };
        currentRow++;

        sheet.getCell(`B${currentRow}`).value = dto.company.address;
        // Map left info
        dto.documentInfoLeft.forEach((info, i) => {
            sheet.getCell(`H${currentRow + i}`).value = info.label;
            sheet.getCell(`I${currentRow + i}`).value = info.value;
        });
        // Map right info
        dto.documentInfoRight.forEach((info, i) => {
            sheet.getCell(`J${currentRow + i}`).value = info.label;
            sheet.getCell(`K${currentRow + i}`).value = info.value;
        });

        const docInfoEndRow = currentRow + Math.max(0, dto.documentInfoLeft.length - 1, dto.documentInfoRight.length - 1);
        applyBoxBorder(sheet, docInfoStartRow, 1, docInfoEndRow, 11, 'medium');
        currentRow = docInfoEndRow + 2; // 1 row gap

        // --- Buyer Info ---
        if (dto.buyer) {
            const buyerStartRow = currentRow;
            sheet.getCell(`A${currentRow}`).value = "BILL TO:";
            sheet.getCell(`A${currentRow}`).font = { bold: true };
            sheet.getCell(`B${currentRow}`).value = dto.buyer.name;
            currentRow++;
            sheet.getCell(`B${currentRow}`).value = dto.buyer.address;
            currentRow++;
            sheet.getCell(`B${currentRow}`).value = `${dto.buyer.city}, ${dto.buyer.state} - ${dto.buyer.pincode}`;
            currentRow++;
            sheet.getCell(`B${currentRow}`).value = `GSTIN: ${dto.buyer.gstin}`;

            applyBoxBorder(sheet, buyerStartRow, 1, currentRow, 11, 'medium');
            currentRow += 2; // 1 row gap (currentRow was at last data row, so +2 means skip 1 row before table)
        }

        // Items Table Header
        const showQuantityColumn = !dto.hideQuantityColumn;
        const headers = showQuantityColumn
            ? ["Sl No.", "Description", "HSN/SAC", "Qty", "Unit", "Rate", "Taxable", "CGST", "SGST", "IGST", "Total"]
            : ["Sl No.", "Description", "HSN/SAC", "Unit", "Taxable", "CGST", "SGST", "IGST", "Total"];

        const maxCol = headers.length;

        sheet.getRow(currentRow).values = headers;
        sheet.getRow(currentRow).font = { bold: true };
        const tableStartRow = currentRow;
        currentRow++;

        // Items
        dto.items.forEach((item, idx) => {
            const row = sheet.getRow(currentRow);
            const rowVals = showQuantityColumn
                ? [
                    idx + 1,
                    item.description,
                    item.hsnSac,
                    item.quantity,
                    item.unit,
                    item.rate,
                    item.taxableAmount,
                    item.cgstAmount ?? (item.taxableAmount * item.cgstRate / 100),
                    item.sgstAmount ?? (item.taxableAmount * item.sgstRate / 100),
                    item.igstAmount ?? (item.taxableAmount * item.igstRate / 100),
                    item.totalAmount ?? (item.taxableAmount + (item.cgstAmount ?? 0) + (item.sgstAmount ?? 0) + (item.igstAmount ?? 0))
                ]
                : [
                    idx + 1,
                    item.description,
                    item.hsnSac,
                    item.unit,
                    item.taxableAmount,
                    item.cgstAmount ?? (item.taxableAmount * item.cgstRate / 100),
                    item.sgstAmount ?? (item.taxableAmount * item.sgstRate / 100),
                    item.igstAmount ?? (item.taxableAmount * item.igstRate / 100),
                    item.totalAmount ?? (item.taxableAmount + (item.cgstAmount ?? 0) + (item.sgstAmount ?? 0) + (item.igstAmount ?? 0))
                ];

            row.values = rowVals;
            currentRow++;
        });

        // Apply grid borders to entire table including items
        applyGridBorder(sheet, tableStartRow, 1, Math.max(currentRow - 1, tableStartRow), maxCol);
        // Overwrite outer border with medium
        applyBoxBorder(sheet, tableStartRow, 1, Math.max(currentRow - 1, tableStartRow), maxCol, 'medium');

        currentRow += 2; // 1 row gap

        const totalsStartRow = currentRow;
        // Totals
        dto.totals.forEach((total) => {
            sheet.getCell(`${showQuantityColumn ? 'J' : 'H'}${currentRow}`).value = total.label;
            sheet.getCell(`${showQuantityColumn ? 'K' : 'I'}${currentRow}`).value = total.amount;
            if (total.bold) {
                sheet.getCell(`${showQuantityColumn ? 'J' : 'H'}${currentRow}`).font = { bold: true };
                sheet.getCell(`${showQuantityColumn ? 'K' : 'I'}${currentRow}`).font = { bold: true };
            }
            currentRow++;
        });

        if (dto.totals.length > 0) {
            applyBoxBorder(sheet, totalsStartRow, showQuantityColumn ? 10 : 8, currentRow - 1, showQuantityColumn ? 11 : 9, 'medium');
        }

        currentRow += 2; // 1 row gap

        const amountInWordsStart = currentRow;
        sheet.getCell(`A${currentRow}`).value = "Amount in Words:";
        sheet.getCell(`A${currentRow}`).font = { bold: true };
        sheet.getCell(`B${currentRow}`).value = dto.amountInWords;
        applyBoxBorder(sheet, amountInWordsStart, 1, amountInWordsStart, maxCol, 'medium');

        currentRow += 2; // 1 row gap before extra tables

        // Extra Tables (for Travel Invoices)
        if (dto.extraTables && dto.extraTables.length > 0) {
            dto.extraTables.forEach((table) => {
                const tableStart = currentRow;
                sheet.getCell(`A${currentRow}`).value = table.title || "Details";
                sheet.getCell(`A${currentRow}`).font = { bold: true, size: 12 };
                currentRow++;

                const tableHeaders = table.columns;
                sheet.getRow(currentRow).values = tableHeaders;
                sheet.getRow(currentRow).font = { bold: true };
                currentRow++;

                table.rows.forEach((row) => {
                    sheet.getRow(currentRow).values = row;
                    currentRow++;
                });

                applyGridBorder(sheet, tableStart + 1, 1, Math.max(currentRow - 1, tableStart + 1), tableHeaders.length);
                applyBoxBorder(sheet, tableStart, 1, Math.max(currentRow - 1, tableStart), tableHeaders.length, 'medium');

                currentRow += 2;
            });
        }

        const documentEndRow = currentRow - 1; // last written row

        // Overall Outer Border for the whole document
        applyBoxBorder(sheet, documentStartRow, 1, documentEndRow, 11, 'medium');

        // Dynamic Column Widths based on content
        sheet.columns.forEach((column, i) => {
            let maxColumnLength = 0;
            column.eachCell?.({ includeEmpty: false }, (cell) => {
                const val = cell.value?.toString() || "";
                // Ignore fully merged rows spanning multiple columns for width calculation
                if (val.length > maxColumnLength && !cell.isMerged) {
                    maxColumnLength = val.length;
                }
            });

            // Add a little padding, min 10, max 60 so descriptions don't make it infinitely wide
            column.width = Math.min(60, Math.max(10, maxColumnLength + 2));

            // Specific overrides for aesthetics
            if (i === 1) column.width = Math.max(40, column.width!); // Description col
        });

    } // end of copyLabels loop

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
}
