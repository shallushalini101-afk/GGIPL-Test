
import { prisma } from "../config/prisma";
import { taxProClient } from "../integrations/taxpro/taxproClient";
import { buildIrnPayload } from "./irnPayloadBuilder"; // Helper to be verified
import { IrnStatus } from "@prisma/client";

export class InvoiceIrnService {

    async submitInvoiceForIrn(invoiceId: string, userId?: string) {
        return await prisma.$transaction(async (tx) => {
            // 1. Fetch & Lock (Postgres row checking)
            const invoice = await tx.invoice.findUnique({
                where: { id: invoiceId },
                include: { companySnapshot: true, irnRecord: true, items: true },
            });

            if (!invoice) throw { status: 404, message: "Invoice not found" };

            // 2. Validate State
            if (invoice.status === "CANCELLED") throw { status: 400, message: "Invoice is cancelled" };
            if (invoice.irnStatus === "GENERATED" || invoice.irnRecord?.status === "ACTIVE") {
                return invoice; // Idempotent success
            }
            if (!invoice.companySnapshot) throw { status: 400, message: "Snapshot missing. Cannot submit." };

            // 3. Prepare Payload
            // We need to ensure buildIrnPayload is compatible. For now, assuming it returns standard schema.
            // In a real scenario, we might need a dedicated mapper for TaxPro's specific JSON structure if it differs from standard e-inv schema.
            const payload = buildIrnPayload(invoice.companySnapshot, invoice);

            // 4. Call Vendor
            const { response, rawResponse } = await taxProClient.generateEinvoice(payload);

            if (response.Status === "0") {
                // Failed at vendor level
                const error = response.ErrorDetails?.[0];
                // Log failure details to DB? (Optional: could create a failed IRNRecord or just throw)
                throw {
                    status: 400,
                    message: `IRN Generation Failed: ${error?.ErrorMessage} (Code: ${error?.ErrorCode})`,
                    details: response.ErrorDetails
                };
            }

            // 5. Success - Update DB
            const info = response.InfoDtls?.[0]?.Desc;
            if (!info) throw { status: 502, message: "Vendor success but missing InfoDtls" };

            const irnRecord = await tx.iRNRecord.create({
                data: {
                    invoiceId: invoice.id,
                    irnNumber: info.Irn,
                    ackNumber: String(info.AckNo),
                    ackDate: new Date(info.AckDt),
                    signedQr: info.SignedQRCode,
                    status: "ACTIVE",
                    genRequestJson: payload as any,
                    genResponseJson: rawResponse as any,
                    generatedAt: new Date(),
                },
            });

            const updatedInvoice = await tx.invoice.update({
                where: { id: invoiceId },
                data: {
                    status: "IRN_GENERATED",
                    irnStatus: "GENERATED",
                    immutableAt: new Date(),
                    immutableReason: "IRN Generated",
                },
            });

            return updatedInvoice;
        });
    }

    async cancelInvoiceIrn(invoiceId: string, reasonCode: string, remark: string, userId?: string) {
        return await prisma.$transaction(async (tx) => {
            const invoice = await tx.invoice.findUnique({
                where: { id: invoiceId },
                include: { irnRecord: true },
            });

            if (!invoice) throw { status: 404, message: "Invoice not found" };
            if (!invoice.irnRecord || invoice.irnRecord.status !== "ACTIVE") {
                throw { status: 400, message: "Active IRN not found for cancellation" };
            }

            // Call Vendor
            const { response, rawResponse } = await taxProClient.cancelEinvoice(
                invoice.irnRecord.irnNumber,
                reasonCode,
                remark
            );

            if (response.Status === "0") {
                const error = response.ErrorDetails?.[0];
                throw {
                    status: 400,
                    message: `IRN Cancellation Failed: ${error?.ErrorMessage}`,
                    details: response.ErrorDetails
                };
            }

            // Success
            await tx.iRNRecord.update({
                where: { id: invoice.irnRecord.id },
                data: {
                    status: "CANCELLED",
                    cancelRequestJson: { reasonCode, remark },
                    cancelResponseJson: rawResponse as any,
                    cancelledAt: new Date(),
                },
            });

            const updatedInvoice = await tx.invoice.update({
                where: { id: invoiceId },
                data: {
                    status: "CANCELLED",
                    irnStatus: "CANCELLED",
                    immutableAt: new Date(),
                    immutableReason: "IRN Cancelled",
                    cancellationReason: remark,
                },
            });

            return updatedInvoice;
        });
    }
}

export const invoiceIrnService = new InvoiceIrnService();
