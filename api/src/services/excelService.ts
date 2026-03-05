import { Workbook } from "exceljs";
import QRCode from "qrcode";
import { DocumentPdfDTO, DocumentPdfItem } from "./documentPdfRenderer";

export async function generateDocumentExcel(dto: DocumentPdfDTO): Promise<Buffer> {
    const workbook = new Workbook();
    const sheet = workbook.addWorksheet(dto.title || "Export");

    // Title
    sheet.mergeCells("A1:K1");
    const titleCell = sheet.getCell("A1");
    titleCell.value = dto.title;
    titleCell.font = { bold: true, size: 14 };
    titleCell.alignment = { horizontal: "center" };

    // Subtitle
    sheet.mergeCells("A2:K2");
    const subtitleCell = sheet.getCell("A2");
    subtitleCell.value = dto.subtitle || "";
    subtitleCell.font = { italic: true };
    subtitleCell.alignment = { horizontal: "center" };

    let currentRow = 4;

    // Company Info vs Document Info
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

    currentRow += Math.max(3, dto.documentInfoLeft.length, dto.documentInfoRight.length) + 1;

    // IRN Details
    if (dto.irn) {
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
            // Place QR code image over K column, make it larger based on feedback
            sheet.addImage(imageId, {
                tl: { col: 10, row: currentRow - 3 }, // K column, aligned with Ack Date
                ext: { width: 130, height: 130 }
            });
        }

        currentRow += Math.max(2, 7); // ensure we clear both the text and the height of the image
    }

    // Buyer Info
    if (dto.buyer) {
        sheet.getCell(`A${currentRow}`).value = "BILL TO:";
        sheet.getCell(`A${currentRow}`).font = { bold: true };
        sheet.getCell(`B${currentRow}`).value = dto.buyer.name;
        currentRow++;
        sheet.getCell(`B${currentRow}`).value = dto.buyer.address;
        currentRow++;
        sheet.getCell(`B${currentRow}`).value = `${dto.buyer.city}, ${dto.buyer.state} - ${dto.buyer.pincode}`;
        currentRow++;
        sheet.getCell(`B${currentRow}`).value = `GSTIN: ${dto.buyer.gstin}`;
        currentRow += 2;
    }

    // Items Table Header
    const showQuantityColumn = !dto.hideQuantityColumn;
    const headers = showQuantityColumn
        ? ["Sl No.", "Description", "HSN/SAC", "Qty", "Unit", "Rate", "Taxable", "CGST", "SGST", "IGST", "Total"]
        : ["Sl No.", "Description", "HSN/SAC", "Unit", "Taxable", "CGST", "SGST", "IGST", "Total"];

    sheet.getRow(currentRow).values = headers;
    sheet.getRow(currentRow).font = { bold: true };
    sheet.getRow(currentRow).eachCell((cell) => {
        cell.border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
    });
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

    currentRow++;

    // Totals
    dto.totals.forEach((total) => {
        sheet.getCell(`J${currentRow}`).value = total.label;
        sheet.getCell(`K${currentRow}`).value = total.amount;
        if (total.bold) {
            sheet.getCell(`J${currentRow}`).font = { bold: true };
            sheet.getCell(`K${currentRow}`).font = { bold: true };
        }
        currentRow++;
    });

    currentRow++;
    sheet.getCell(`A${currentRow}`).value = "Amount in Words:";
    sheet.getCell(`A${currentRow}`).font = { bold: true };
    sheet.getCell(`B${currentRow}`).value = dto.amountInWords;

    // Extra Tables (for Travel Invoices)
    if (dto.extraTables && dto.extraTables.length > 0) {
        currentRow += 3;
        dto.extraTables.forEach((table) => {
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
            currentRow += 2;
        });
    }

    // Column Widths
    sheet.columns = [
        { width: 8 },  // A
        { width: 40 }, // B
        { width: 15 }, // C
        { width: 10 }, // D
        { width: 10 }, // E
        { width: 15 }, // F
        { width: 15 }, // G
        { width: 15 }, // H
        { width: 15 }, // I
        { width: 15 }, // J
        { width: 20 }, // K
    ];

    const buffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(buffer);
}
