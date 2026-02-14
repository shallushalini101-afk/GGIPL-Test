
import { prisma } from "../config/prisma";
import { taxProClient } from "../integrations/taxpro/taxproClient";
import {
    buildIrnPayload,
    buildCreditNoteIrnPayload,
    buildDebitNoteIrnPayload,
    buildTravelInvoiceIrnPayload
} from "./irnPayloadBuilder";
import { IrnStatus, Prisma } from "@prisma/client";
import { mapTaxProError, createTaxProErrorDetails } from "../integrations/taxpro/errorMapper";
import { createErrorResponse } from "../utils/apiResponse";

export type DocumentType = "INVOICE" | "CREDIT_NOTE" | "DEBIT_NOTE" | "TRAVEL_INVOICE";

export type IrnPartyDTO = {
    name: string;
    address: string;
    state: string;
    country: string;
    pincode: string;
    pan?: string;
    gstin?: string;
};

export type IrnItemDTO = {
    description: string;
    hsnSac: string;
    quantity: number;
    rate: number;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
    amount: number;
};

export type IrnTaxSummaryDTO = {
    taxableValue: number;
    cgst: number;
    sgst: number;
    igst: number;
    totalTax: number;
};

export type IrnPayloadDTO = {
    Version: string;
    TranDtls: {
        TaxSch: string;
        SupTyp: string;
        RegRev: string;
        EcmGstin: string | null;
        IgstOnIntra: string;
    };
    DocDtls: {
        Typ: string;
        No: string;
        Dt: string;
    };
    SellerDtls: {
        Gstin: string;
        LglNm: string;
        TrdNm: string;
        Addr1: string;
        Addr2: string | null;
        Loc: string;
        Pin: number;
        Stcd: string;
        Ph: string | null;
        Em: string | null;
    };
    BuyerDtls: {
        Gstin: string;
        LglNm: string;
        TrdNm: string | null;
        Pos: string;
        Addr1: string;
        Addr2: string | null;
        Loc: string;
        Pin: number;
        Stcd: string;
        Ph: string | null;
        Em: string | null;
    };
    ItemList: Array<{
        SlNo: string;
        PrdDesc: string;
        IsServc: string;
        HsnCd: string;
        Barcde?: string | null;
        Qty: number;
        FreeQty?: number;
        Unit: string;
        UnitPrice: number;
        TotAmt: number;
        Discount?: number;
        PreTaxVal?: number;
        AssAmt: number;
        GstRt: number;
        IgstAmt: number;
        CgstAmt: number;
        SgstAmt: number;
        CesRt?: number;
        CesAmt?: number;
        CesNonAdvlAmt?: number;
        StateCesRt?: number;
        StateCesAmt?: number;
        StateCesNonAdvlAmt?: number;
        OthChrg?: number;
        TotItemVal: number;
    }>;
    ValDtls: {
        AssVal: number;
        CgstVal: number;
        SgstVal: number;
        IgstVal: number;
        CesVal?: number;
        StCesVal?: number;
        Discount?: number;
        OthChrg?: number;
        RndOffAmt?: number;
        TotInvVal: number;
        TotInvValFc?: number;
    };
    PayDtls?: any;
    RefDtls?: any;
    AddlDocDtls?: any;
    ExpDtls?: any;
    EwbDtls?: any;
};

export type TravelInvoiceIrnPayloadDTO = {
    travelInvoice: {
        number: string;
        date: string;
        taxableAmount: number;
        total: number;
    };
};

export type CreditNoteIrnPayloadDTO = {
    seller: IrnPartyDTO;
    buyer: IrnPartyDTO;
    creditNote: {
        number: string;
        date: string;
        taxableAmount: number;
        total: number;
    };
    referenceInvoiceIrn: string;
    items: IrnItemDTO[];
    taxSummary: IrnTaxSummaryDTO;
    totalCreditNoteValue: number;
    sellerGstin: string;
    sellerStateCode: string;
    sellerCity: string;
    gstRange: string;
    gstDivision: string;
    gstCommissionerate: string;
};

export type DebitNoteIrnPayloadDTO = {
    debitNote: {
        number: string;
        date: string;
        taxableAmount: number;
        total: number;
    };
    referenceInvoiceIrn: string;
};

export class DocumentIrnService {

    async submitDocumentForIrn(docType: DocumentType, docId: string, userId?: string) {
        return await prisma.$transaction(async (tx) => {
            // 1. Fetch document based on type
            let document: any;
            let payload: any;
            let snapshot: any;

            switch (docType) {
                case "INVOICE":
                    document = await tx.invoice.findUnique({
                        where: { id: docId },
                        include: { companySnapshot: true, irnRecord: true, items: true, employee: true, account: true },
                    });
                    if (!document) throw { status: 404, message: "Invoice not found" };
                    if (document.status === "CANCELLED") throw { status: 400, message: "Invoice is cancelled" };
                    if (document.irnRecord?.status === "ACTIVE") return document;
                    if (!document.companySnapshot) throw { status: 400, message: "Snapshot missing" };
                    payload = buildIrnPayload(document.companySnapshot, document);
                    break;

                case "CREDIT_NOTE":
                    document = await tx.creditNote.findUnique({
                        where: { id: docId },
                        include: {
                            items: true,
                            irnRecord: true,
                            invoice: { include: { irnRecord: true, companySnapshot: true, employee: true, account: true } }
                        },
                    });
                    if (!document) throw { status: 404, message: "Credit Note not found" };
                    if (document.status === "CANCELLED") throw { status: 400, message: "Credit Note is cancelled" };
                    if (document.irnRecord?.status === "ACTIVE") return document;
                    const refIrn = document.invoice?.irnRecord?.irnNumber;
                    if (!refIrn) throw { status: 400, message: "Reference invoice IRN missing" };
                    snapshot = document.invoice.companySnapshot;
                    if (!snapshot) throw { status: 400, message: "Snapshot missing" };
                    payload = buildCreditNoteIrnPayload(snapshot, document, document.invoice, refIrn);
                    break;

                case "TRAVEL_INVOICE":
                    document = await tx.travelInvoice.findUnique({
                        where: { id: docId },
                        include: { items: true, irnRecord: true, purchaseOrder: { include: { account: true } }, employee: true },
                    });
                    if (!document) throw { status: 404, message: "Travel Invoice not found" };
                    if (document.status === "CANCELLED") throw { status: 400, message: "Travel Invoice is cancelled" };
                    if (document.irnRecord?.status === "ACTIVE") return document;
                    // Note: Travel Invoices currently use a simpler payload without a full snapshot in some places, 
                    // but we should pass relevant data here.
                    payload = buildTravelInvoiceIrnPayload({ travelInvoice: document });
                    break;

                case "DEBIT_NOTE":
                    document = await tx.debitNote.findUnique({
                        where: { id: docId },
                        include: { irnRecord: true, referenceInvoice: { include: { irnRecord: true } } },
                    });
                    if (!document) throw { status: 404, message: "Debit Note not found" };
                    if (document.status === "CANCELLED") throw { status: 400, message: "Debit Note is cancelled" };
                    if (document.irnRecord?.status === "ACTIVE") return document;
                    const refInvIrn = document.referenceInvoice?.irnRecord?.irnNumber;
                    if (!refInvIrn) throw { status: 400, message: "Reference invoice IRN missing" };
                    payload = buildDebitNoteIrnPayload({ debitNote: document, referenceInvoiceIrn: refInvIrn });
                    break;

                default:
                    throw { status: 400, message: "Unsupported document type" };
            }

            // 2. Call TaxPro
            let response, rawResponse;
            try {
                const result = await taxProClient.generateEinvoice(payload);
                response = result.response;
                rawResponse = result.rawResponse;
            } catch (err: any) {
                if (err.response?.data?.ErrorDetails) {
                    const mapped = mapTaxProError(err.response.data);
                    const details = createTaxProErrorDetails(err.response.data, { docId, docType });
                    throw { status: 400, ...createErrorResponse(mapped.code, mapped.message, details) };
                }
                throw err;
            }

            if (response.Status === "0" || response.Status === 0) {
                const mapped = mapTaxProError(response);
                const details = createTaxProErrorDetails(response, { docId, docType });
                throw { status: 400, ...createErrorResponse(mapped.code, mapped.message, details) };
            }

            // 3. Success - Update DB
            const responseKeys = Object.keys(response);
            console.log(`[TaxPro] Success! Doc: ${docId}, Keys: ${responseKeys.join(", ")}`);

            let info: any = null;

            // Handle stringified Data field (Found in recent logs)
            if (typeof response.Data === 'string' && response.Data.trim().startsWith('{')) {
                try {
                    const parsedData = JSON.parse(response.Data);
                    info = parsedData;
                    console.log("[TaxPro] Successfully parsed stringified Data field.");
                } catch (e) {
                    console.error("[TaxPro] Failed to parse Data string:", e);
                }
            }

            // Fallback to other variations if Data parsing failed or wasn't applicable
            if (!info) {
                info =
                    response.InfoDtls?.[0]?.Desc ||
                    (response as any).Data?.InfoDtls?.[0]?.Desc ||
                    (response as any).Data?.[0]?.Desc ||
                    (response as any).Data?.Desc ||
                    (response as any).Desc ||
                    (Array.isArray(response.Data) ? response.Data[0]?.Desc : null);
            }

            if (!info || (!info.Irn && !info.IRN)) {
                console.error(`[TaxPro] Failed to find InfoDetails (IRN) in success response. Full body: ${JSON.stringify(response)}`);
                throw { status: 502, message: "Vendor success but missing InfoDetails", details: response };
            }

            const irnNumber = info.Irn || info.IRN;
            console.log(`[TaxPro] Successfully extracted IRN: ${irnNumber?.substring(0, 10)}...`);

            const irnData: any = {
                irnNumber: irnNumber,
                ackNumber: info.AckNo ? String(info.AckNo) : undefined,
                ackDate: info.AckDt ? new Date(info.AckDt.replace(' ', 'T')) : undefined,
                signedInvoice: info.SignedInvoice || undefined,
                signedQr: info.SignedQRCode || info.SignedQrCode || undefined,
                status: (info.Status === "ACT" || info.Status === "ACTIVE") ? "ACTIVE" : "CANCELLED",
                genRequestJson: payload as any,
                genResponseJson: rawResponse as any,
                generatedAt: new Date(),
            };

            if (docType === "INVOICE") irnData.invoiceId = docId;
            else if (docType === "CREDIT_NOTE") irnData.creditNoteId = docId;
            else if (docType === "TRAVEL_INVOICE") irnData.travelInvoiceId = docId;
            else if (docType === "DEBIT_NOTE") irnData.debitNoteId = docId;

            await tx.iRNRecord.create({ data: irnData });

            // Update main document status
            switch (docType) {
                case "INVOICE":
                    return await tx.invoice.update({
                        where: { id: docId },
                        data: { status: "IRN_GENERATED", irnStatus: "GENERATED", immutableAt: new Date(), immutableReason: "IRN Generated" },
                        include: { irnRecord: true }
                    });
                case "CREDIT_NOTE":
                    return await tx.creditNote.update({
                        where: { id: docId },
                        data: { status: "ISSUED", immutableAt: new Date(), immutableReason: "IRN Generated" },
                        include: { irnRecord: true }
                    });
                case "TRAVEL_INVOICE":
                    return await tx.travelInvoice.update({
                        where: { id: docId },
                        data: { status: "SUBMITTED", immutableAt: new Date(), immutableReason: "IRN Generated" },
                        include: { irnRecord: true }
                    });
                case "DEBIT_NOTE":
                    return await tx.debitNote.update({
                        where: { id: docId },
                        data: { status: "ISSUED", immutableAt: new Date(), immutableReason: "IRN Generated" },
                        include: { irnRecord: true }
                    });
            }
        });
    }

    async cancelDocumentIrn(docType: DocumentType, docId: string, reasonCode: string, remark: string, userId?: string) {
        const normalizedReasonCode = String(reasonCode).trim();
        if (!["1", "2", "3", "4"].includes(normalizedReasonCode)) {
            throw { status: 400, message: "Invalid reason code. Must be 1, 2, 3, or 4." };
        }

        return await prisma.$transaction(async (tx) => {
            let document: any;
            switch (docType) {
                case "INVOICE": document = await tx.invoice.findUnique({ where: { id: docId }, include: { irnRecord: true } }); break;
                case "CREDIT_NOTE": document = await tx.creditNote.findUnique({ where: { id: docId }, include: { irnRecord: true } }); break;
                case "TRAVEL_INVOICE": document = await tx.travelInvoice.findUnique({ where: { id: docId }, include: { irnRecord: true } }); break;
                case "DEBIT_NOTE": document = await tx.debitNote.findUnique({ where: { id: docId }, include: { irnRecord: true } }); break;
            }

            if (!document) throw { status: 404, message: "Document not found" };
            if (!document.irnRecord || document.irnRecord.status !== "ACTIVE") {
                throw { status: 400, message: "Active IRN not found for cancellation" };
            }

            // Call TaxPro
            const { response, rawResponse } = await taxProClient.cancelEinvoice(
                document.irnRecord.irnNumber,
                normalizedReasonCode,
                remark
            );

            if (response.Status === "0") {
                throw { status: 400, message: `Cancellation Failed: ${response.ErrorDetails?.[0]?.ErrorMessage}`, details: response.ErrorDetails };
            }

            // Update IRN Record
            await tx.iRNRecord.update({
                where: { id: document.irnRecord.id },
                data: {
                    status: "CANCELLED",
                    cancelRequestJson: { reasonCode: normalizedReasonCode, remark },
                    cancelResponseJson: rawResponse as any,
                    cancelledAt: new Date(),
                }
            });

            // Update Doc Status (all documented types use 'CANCELLED' status)
            const updateData = {
                status: "CANCELLED" as any,
                immutableAt: new Date(),
                immutableReason: "IRN Cancelled",
                cancellationReason: remark
            };

            switch (docType) {
                case "INVOICE": return await tx.invoice.update({ where: { id: docId }, data: { ...updateData, irnStatus: "CANCELLED" }, include: { irnRecord: true } });
                case "CREDIT_NOTE": return await tx.creditNote.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
                case "TRAVEL_INVOICE": return await tx.travelInvoice.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
                case "DEBIT_NOTE": return await tx.debitNote.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
            }
        });
    }
}

export const documentIrnService = new DocumentIrnService();
