
import { prisma } from "../config/prisma";
import { taxProClient } from "../integrations/taxpro/taxproClient";
import { buildIrnPayload } from "./irnPayloadBuilder"; // Helper to be verified
import { IrnStatus, Prisma } from "@prisma/client";
import { mapTaxProError, createTaxProErrorDetails } from "../integrations/taxpro/errorMapper";
import { createErrorResponse } from "../utils/apiResponse";

// GSTIN validation regex (15 chars: 2 state + 10 PAN + 1 entity + 1 Z + 1 checksum)
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

function validateGSTIN(gstin: string | null | undefined, label: string): void {
    if (!gstin || gstin.length !== 15 || !GSTIN_REGEX.test(gstin)) {
        throw { status: 400, message: `Invalid ${label} GSTIN: ${gstin || 'missing'}` };
    }
}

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

            // 3. GSTIN Validation (COMMAND 7)
            validateGSTIN(invoice.companySnapshot.gstin, "Seller");
            // For B2B, validate buyer GSTIN if present (assuming account has GSTIN)
            // TODO: Fetch account GSTIN if needed for B2B validation

            // 4. Prepare Payload
            const payload = buildIrnPayload(invoice.companySnapshot, invoice);

            // 5. Call Vendor (CODEX E: with duplicate recovery)
            let response, rawResponse;
            try {
                const result = await taxProClient.generateEinvoice(payload);
                response = result.response;
                rawResponse = result.rawResponse;
            } catch (err: any) {
                // CODEX E + CODEX 2: Handle duplicate IRN error with standardized format
                if (err.isDuplicateError) {
                    console.log('[IRN Service] Duplicate IRN detected, attempting recovery...');

                    // TaxPro Get IRN endpoint requires IRN number, which we don't have in error
                    // Use error mapper for consistent messaging
                    const mapped = mapTaxProError(err.response?.data);
                    const details = createTaxProErrorDetails(err.response?.data, { invoiceId });

                    throw {
                        status: 409,
                        ...createErrorResponse(mapped.code, mapped.message, details)
                    };
                }

                // CODEX 2: Map other TaxPro errors
                if (err.response?.data?.ErrorDetails) {
                    const mapped = mapTaxProError(err.response.data);
                    const details = createTaxProErrorDetails(err.response.data, { invoiceId });

                    throw {
                        status: err.response?.status === 401 ? 401 : 400,
                        ...createErrorResponse(mapped.code, mapped.message, details)
                    };
                }

                // Re-throw other errors
                throw err;
            }

            if (response.Status === "0" || response.Status === 0) {
                // CODEX 2: Failed at vendor level - map error
                const mapped = mapTaxProError(response);
                const details = createTaxProErrorDetails(response, { invoiceId });

                throw {
                    status: 400,
                    ...createErrorResponse(mapped.code, mapped.message, details)
                };
            }

            // 6. Success - Update DB (COMMAND 8: DB-level duplicate protection)
            const info = response.InfoDtls?.[0]?.Desc;
            if (!info) throw { status: 502, message: "Vendor success but missing InfoDtls" };

            // COMMAND 9: Extract and persist signedInvoice
            const signedInvoice = info.SignedInvoice || null;

            try {
                await tx.iRNRecord.create({
                    data: {
                        invoiceId: invoice.id,
                        irnNumber: info.Irn,
                        ackNumber: String(info.AckNo),
                        ackDate: new Date(info.AckDt),
                        signedQr: info.SignedQRCode,
                        signedInvoice: signedInvoice,
                        status: "ACTIVE",
                        genRequestJson: payload as any,
                        genResponseJson: rawResponse as any,
                        generatedAt: new Date(),
                    },
                });
            } catch (err: any) {
                // COMMAND 8: Handle unique constraint violation on irnNumber
                if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
                    // Duplicate IRN detected - fetch existing record
                    const existing = await tx.iRNRecord.findFirst({
                        where: { irnNumber: info.Irn },
                        include: { invoice: true },
                    });
                    if (existing) {
                        return existing.invoice || invoice;
                    }
                }
                throw err;
            }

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
        // COMMAND 6: Validate reason code and remark
        const normalizedReasonCode = String(reasonCode).trim();
        if (!["1", "2", "3", "4"].includes(normalizedReasonCode)) {
            throw { status: 400, message: `Invalid reason code: ${reasonCode}. Must be 1, 2, 3, or 4.` };
        }
        if (!remark || remark.trim().length < 3 || remark.trim().length > 100) {
            throw { status: 400, message: "Remark must be between 3 and 100 characters." };
        }

        return await prisma.$transaction(async (tx) => {
            const invoice = await tx.invoice.findUnique({
                where: { id: invoiceId },
                include: { irnRecord: true },
            });

            if (!invoice) throw { status: 404, message: "Invoice not found" };
            if (!invoice.irnRecord || invoice.irnRecord.status !== "ACTIVE") {
                throw { status: 400, message: "Active IRN not found for cancellation" };
            }

            // COMMAND 5: Enforce 24-hour cancellation window
            const ackDate = invoice.irnRecord.ackDate || invoice.irnRecord.generatedAt || invoice.irnRecord.createdAt;
            if (!ackDate) {
                throw { status: 500, message: "Cannot determine IRN generation time" };
            }
            const hoursSinceGeneration = (Date.now() - ackDate.getTime()) / (1000 * 60 * 60);
            if (hoursSinceGeneration > 24) {
                throw {
                    status: 422,
                    message: `IRN can only be cancelled within 24 hours. Generated ${Math.floor(hoursSinceGeneration)} hours ago.`,
                };
            }

            // TODO: COMMAND 5 - EWB Guard (if EWB tracking is implemented)
            // if (invoice.ewbStatus === 'ACTIVE') {
            //     throw { status: 422, message: "Cannot cancel IRN: Active E-Way Bill exists" };
            // }

            // Call Vendor
            const { response, rawResponse } = await taxProClient.cancelEinvoice(
                invoice.irnRecord.irnNumber!,
                normalizedReasonCode,
                remark.trim()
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
                    cancelRequestJson: { reasonCode: normalizedReasonCode, remark: remark.trim() },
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
                    cancellationReason: remark.trim(),
                },
            });

            return updatedInvoice;
        });
    }
}

export const invoiceIrnService = new InvoiceIrnService();
