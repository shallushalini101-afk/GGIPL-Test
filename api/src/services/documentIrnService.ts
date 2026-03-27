
import { prisma } from "../config/prisma";
import { taxProClient } from "../integrations/taxpro/taxproClient";
import {
    buildIrnPayload,
    buildCreditNoteIrnPayload,
    buildDebitNoteIrnPayload,
    buildTravelInvoiceIrnPayload
} from "./irnPayloadBuilder";
import { IrnStatus, Prisma } from "@prisma/client";
import { mapTaxProError, createTaxProErrorDetails, isTaxProDuplicate } from "../integrations/taxpro/errorMapper";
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
    discountType?: "AMOUNT" | "PERCENT";
    discountValue?: number;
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

export type DebitNoteIrnPayloadDTO = IrnPayloadDTO;

export class DocumentIrnService {
    private assertIrnGenerationAllowed(document: any, label: string) {
        if (!document?.irnRecord) return;
        const irnStatus = String(document.irnRecord.status || "").toUpperCase();
        if (!irnStatus) return;
        if (irnStatus === "ACTIVE" || irnStatus === "CANCELLED") {
            throw { status: 400, message: `${label} IRN is already ${irnStatus}. Generation is not allowed again.` };
        }
        throw { status: 400, message: `${label} already has IRN record status ${irnStatus}. Generation is not allowed again.` };
    }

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
                    this.assertIrnGenerationAllowed(document, "Invoice");
                    if (!document.companySnapshot) throw { status: 400, message: "Snapshot missing" };
                    payload = buildIrnPayload(document.companySnapshot, document);
                    break;

                case "CREDIT_NOTE": {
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
                    this.assertIrnGenerationAllowed(document, "Credit Note");
                    const refIrn = document.invoice?.irnRecord?.irnNumber;
                    if (!refIrn) throw { status: 400, message: "Reference invoice IRN missing" };
                    snapshot = document.invoice.companySnapshot;
                    if (!snapshot) throw { status: 400, message: "Snapshot missing" };
                    payload = buildCreditNoteIrnPayload(snapshot, document, document.invoice, refIrn);
                    break;
                }

                case "TRAVEL_INVOICE": {
                    document = await tx.travelInvoice.findUnique({
                        where: { id: docId },
                        include: { items: true, irnRecord: true, purchaseOrder: { include: { account: true, items: { include: { service: true } } } }, employee: true },
                    });
                    if (!document) throw { status: 404, message: "Travel Invoice not found" };
                    // IRN lifecycle is independent of internal workflow status.
                    if (document.irnStatus && document.irnStatus !== "IRN_DRAFT") {
                        throw { status: 400, message: `Travel Invoice IRN is already ${String(document.irnStatus).toUpperCase()}. Generation is not allowed again.` };
                    }
                    this.assertIrnGenerationAllowed(document, "Travel Invoice");

                    // Fetch current settings for snapshot
                    const companySettings = await tx.companySettings.findFirst();
                    if (!companySettings) throw { status: 400, message: "Company settings missing" };
                    const invSettings = await tx.invoiceSettings.findFirst();
                    if (!invSettings) throw { status: 400, message: "Invoice settings missing" };

                    // Map settings to a format expected by builder
                    const travelSnapshot = {
                        gstin: companySettings.gstin,
                        legalName: companySettings.legalName,
                        companyName: companySettings.companyName,
                        address: companySettings.address,
                        pincode: companySettings.pincode,
                        invoiceCity: invSettings.invoiceCity,
                        invoiceStateCode: invSettings.invoiceStateCode,
                        invoicePhone: invSettings.invoicePhone,
                        invoiceEmail: invSettings.invoiceEmail,
                    };

                    payload = buildTravelInvoiceIrnPayload(travelSnapshot, document);
                    break;
                }

                case "DEBIT_NOTE": {
                    document = await tx.debitNote.findUnique({
                        where: { id: docId },
                        include: { 
                            irnRecord: true, 
                            referenceInvoice: { 
                                include: { 
                                    irnRecord: true,
                                    companySnapshot: true,
                                    account: true
                                } 
                            } 
                        },
                    });
                    if (!document) throw { status: 404, message: "Debit Note not found" };
                    if (document.status === "CANCELLED") throw { status: 400, message: "Debit Note is cancelled" };
                    this.assertIrnGenerationAllowed(document, "Debit Note");
                    const refInvIrn = document.referenceInvoice?.irnRecord?.irnNumber;
                    if (!refInvIrn) throw { status: 400, message: "Reference invoice IRN missing" };

                    snapshot = document.referenceInvoice.companySnapshot;
                    if (!snapshot) throw { status: 400, message: "Snapshot missing" };

                    payload = buildDebitNoteIrnPayload(snapshot, document, document.referenceInvoice, refInvIrn);
                    break;
                }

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
                const errorCode = err.response?.data?.ErrorDetails?.[0]?.ErrorCode;
                if (isTaxProDuplicate(err.response?.data) || err.isDuplicateError) {
                    console.log(`[DocumentIrnService] Duplicate detected for ${docType} ${docId}. Attempting auto-sync...`);
                    try {
                        return await this.syncDocumentIrn(tx, docType, docId, userId);
                    } catch (syncErr: any) {
                        console.error("[DocumentIrnService] Auto-sync failed:", syncErr.message);
                        throw err; // Throw original error if sync fails
                    }
                }

                if (err.response?.data?.ErrorDetails) {
                    const mapped = mapTaxProError(err.response.data);
                    const details = createTaxProErrorDetails(err.response.data, { docId, docType });
                    throw { status: 400, ...createErrorResponse(mapped.code, mapped.message, details) };
                }
                throw err;
            }

            // Standard nic success is Status 1.
            if (response.Status === "0" || response.Status === 0) {
                const isDup = isTaxProDuplicate(response);
                console.log(`[DocumentIrnService] Status 0 body found. isDup: ${isDup}`);
                console.log(`[DocumentIrnService] Full Status 0 Response: ${JSON.stringify(response)}`);
                // Check for duplicate in body (sometimes returned as 200 OK with Status 0)
                if (isDup) {
                    console.log(`[DocumentIrnService] Duplicate detected in response body for ${docType} ${docId}. Triggering sync...`);

                    // NEW: Try to extract IRN directly from duplicate error info (NIC often returns it)
                    const existingIrn = (response as any).InfoDtls?.[0]?.Desc?.Irn;
                    if (existingIrn) {
                        console.log(`[DocumentIrnService] Found existing IRN in duplicate error payload: ${existingIrn}. Fetching full details via getIrn...`);
                        try {
                            // Use getIrn(irnNumber) which is the standard GET /Invoice/irn/{irn} endpoint from Postman
                            const getResult = await taxProClient.getIrn(existingIrn);
                            const info = this.extractIrnInfo(getResult.response);
                            if (info?.Irn || info?.IRN) {
                                return await this.saveIrnRecord(tx, docType, docId, info, payload, getResult.rawResponse);
                            }
                        } catch (e: any) {
                            console.error(`[DocumentIrnService] Recovery by IRN failed:`, e.message || e);
                            console.log(`[DocumentIrnService] Falling back to doc-details sync...`);
                        }
                    }

                    try {
                        return await this.syncDocumentIrn(tx, docType, docId, userId);
                    } catch (syncErr: any) {
                        console.error("[DocumentIrnService] Auto-sync failed Exception:", syncErr);
                        console.error("[DocumentIrnService] Auto-sync failed Message:", syncErr.message || "No message");
                        // Fall through to regular error if sync fails
                    }
                }

                const mapped = mapTaxProError(response);
                const details = createTaxProErrorDetails(response, { docId, docType });
                throw { status: 400, message: mapped.message, code: mapped.code, details };
            }

            // 3. Success - Update DB
            const info = this.extractIrnInfo(response);
            if (!info || (!info.Irn && !info.IRN)) {
                console.error(`[TaxPro] Failed to find InfoDetails (IRN) in success response. Full body: ${JSON.stringify(response)}`);
                throw { status: 502, message: "Vendor success but missing InfoDetails", details: response };
            }

            return await this.saveIrnRecord(tx, docType, docId, info, payload, rawResponse);
        });
    }

    async syncDocumentIrn(txIn: any, docType: DocumentType, docId: string, userId?: string): Promise<any> {
        const run = async (tx: any) => {
            const document = await this.fetchSimpleDocument(tx, docType, docId);
            if (!document) throw { status: 404, message: `${docType} not found` };

            // Build details for fetch
            let docNo: string, docTyp: string, docDt: string;
            const dStr = (dt: Date) => {
                const d = new Date(dt);
                const dd = String(d.getDate()).padStart(2, '0');
                const mm = String(d.getMonth() + 1).padStart(2, '0');
                const yyyy = d.getFullYear();
                return `${dd}/${mm}/${yyyy}`;
            };

            if (docType === "INVOICE") {
                const inv = document as any;
                docNo = inv.invoiceNumber;
                docTyp = "INV";
                docDt = dStr(inv.invoiceDate);
            } else if (docType === "CREDIT_NOTE") {
                const cn = document as any;
                docNo = cn.creditNoteNumber;
                docTyp = "CRN";
                docDt = dStr(cn.creditNoteDate);
            } else if (docType === "DEBIT_NOTE") {
                const dn = document as any;
                docNo = dn.debitNoteNumber;
                docTyp = "DBN";
                docDt = dStr(dn.createdAt); // DebitNote uses createdAt for date in payload builder
            } else { // TRAVEL_INVOICE
                const tr = document as any;
                docNo = tr.trNumber;
                docTyp = "INV";
                docDt = dStr(tr.invoiceDate);
            }

            const { response } = await taxProClient.getIrnByDetails(docNo, docTyp, docDt);
            console.log(`[DocumentIrnService] getIrnByDetails Response Status: ${response.Status}`);
            if (response.Status !== 1) {
                console.error(`[DocumentIrnService] Sync Fetch Failed. Response: ${JSON.stringify(response)}`);
            }

            if (response.Status !== 1 || !response.InfoDtls?.[0]?.Desc?.Irn) {
                throw { status: 404, message: "IRN details not found on TaxPro server" };
            }

            const info = response.InfoDtls[0].Desc;
            return await this.saveIrnRecord(tx, docType, docId, info, undefined, response);
        };

        if (txIn) return await run(txIn);
        return await prisma.$transaction(async (tx) => {
            return await run(tx);
        });
    }

    /**
     * Common logic to save/upsert an IRN record and update doc status
     */
    private async saveIrnRecord(
        tx: Prisma.TransactionClient,
        docType: DocumentType,
        docId: string,
        info: any,
        genRequest?: any,
        genResponse?: any
    ) {
        const irnNumber = info.Irn || info.IRN;
        if (!irnNumber) throw new Error("IRN number missing in saveIrnRecord");

        const irnData: any = {
            irnNumber,
            ackNumber: info.AckNo ? String(info.AckNo) : undefined,
            ackDate: info.AckDt ? new Date(info.AckDt.replace(' ', 'T')) : undefined,
            signedInvoice: info.SignedInvoice || undefined,
            signedQr: info.SignedQRCode || info.SignedQrCode || undefined,
            status: (info.Status === "ACT" || info.Status === "ACTIVE" || !info.Status) ? "ACTIVE" : "CANCELLED",
            generatedAt: new Date(),
        };

        if (genRequest) irnData.genRequestJson = genRequest;
        if (genResponse) irnData.genResponseJson = genResponse;

        if (docType === "INVOICE") irnData.invoiceId = docId;
        else if (docType === "CREDIT_NOTE") irnData.creditNoteId = docId;
        else if (docType === "TRAVEL_INVOICE") irnData.travelInvoiceId = docId;
        else if (docType === "DEBIT_NOTE") irnData.debitNoteId = docId;

        const irnWhere: any = {};
        if (docType === "INVOICE") irnWhere.invoiceId = docId;
        else if (docType === "CREDIT_NOTE") irnWhere.creditNoteId = docId;
        else if (docType === "TRAVEL_INVOICE") irnWhere.travelInvoiceId = docId;
        else if (docType === "DEBIT_NOTE") irnWhere.debitNoteId = docId;

        await tx.iRNRecord.upsert({
            where: irnWhere,
            create: irnData,
            update: irnData
        });

        const statusMsg = genRequest ? "IRN Generated" : "IRN Synced";
        return await this.updateDocumentStatus(tx, docType, docId, statusMsg);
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

            // CHECK: 24h Window
            const ackDate = document.irnRecord.ackDate;
            if (ackDate) {
                const diffHours = (Date.now() - new Date(ackDate).getTime()) / (1000 * 60 * 60);
                if (diffHours > 24) {
                    throw { status: 400, message: "Cancellation window (24 hours) expired. Please issue a Credit Note instead." };
                }
            }

            try {
                const { response, rawResponse } = await taxProClient.cancelEinvoice(
                    document.irnRecord.irnNumber,
                    normalizedReasonCode,
                    remark
                );

                if (response.Status === "0" || response.Status === 0) {
                    // Check for "Invoice is not active" error (already cancelled)
                    const isAlreadyCancelled = response.ErrorDetails?.some((e: any) =>
                        e.ErrorCode === '9999' ||
                        e.ErrorMessage?.toLowerCase().includes('not active') ||
                        e.ErrorMessage?.toLowerCase().includes('already cancelled')
                    );

                    if (isAlreadyCancelled) {
                        console.log(`[DocumentIrnService] Invoice ${docId} reported as not active/cancelled. Syncing status...`);
                        try {
                            const getRes = await taxProClient.getIrn(document.irnRecord.irnNumber);
                            const info = this.extractIrnInfo(getRes.response);

                            if (info && (info.Status === 'CNL' || info.Status === 'CANCELLED')) {
                                console.log(`[DocumentIrnService] Confirmed cancellation status from portal. Updating local DB.`);
                                // Proceed to update DB as if cancellation succeeded
                                await tx.iRNRecord.update({
                                    where: { id: document.irnRecord.id },
                                    data: {
                                        status: "CANCELLED",
                                        cancelRequestJson: { reasonCode: normalizedReasonCode, remark, note: "Synced from portal" },
                                        cancelResponseJson: getRes.rawResponse as any,
                                        cancelledAt: new Date(), // We don't have exact time, use now
                                    }
                                });
                                // Fall through to document status update below
                            } else {
                                throw { status: 400, message: `Cancellation Failed: Invoice is not active but status on portal is ${info?.Status}`, details: response.ErrorDetails };
                            }
                        } catch (syncErr: any) {
                            console.error("[DocumentIrnService] Failed to verify cancellation status:", syncErr);
                            throw { status: 400, message: `Cancellation Failed: Invoice is not active and sync failed.`, details: response.ErrorDetails };
                        }
                    } else {
                        throw { status: 400, message: `Cancellation Failed: ${response.ErrorDetails?.[0]?.ErrorMessage}`, details: response.ErrorDetails };
                    }
                } else {
                    // Normal success path
                    await tx.iRNRecord.update({
                        where: { id: document.irnRecord.id },
                        data: {
                            status: "CANCELLED",
                            cancelRequestJson: { reasonCode: normalizedReasonCode, remark },
                            cancelResponseJson: rawResponse as any,
                            cancelledAt: new Date(),
                        }
                    });
                }
            } catch (err: any) {
                // Rethrow if it's the status 400 we just threw, otherwise wrap
                if (err.status) throw err;
                throw { status: 502, message: "Cancellation request failed", details: err.response?.data || err.message };
            }

            const baseImmutable: any = { immutableAt: new Date(), immutableReason: "IRN Cancelled" };

            switch (docType) {
                case "INVOICE":
                    return await tx.invoice.update({
                        where: { id: docId },
                        data: { ...baseImmutable, cancellationReason: remark, irnStatus: "CANCELLED", status: "CANCELLED" },
                        include: { irnRecord: true }
                    });
                case "CREDIT_NOTE":
                    return await tx.creditNote.update({
                        where: { id: docId },
                        data: { ...baseImmutable, status: "CANCELLED" },
                        include: { irnRecord: true }
                    });
                case "TRAVEL_INVOICE":
                    return await tx.travelInvoice.update({
                        where: { id: docId },
                        data: { ...baseImmutable, irnStatus: "IRN_CANCELLED" },
                        include: { irnRecord: true }
                    });
                case "DEBIT_NOTE":
                    return await tx.debitNote.update({
                        where: { id: docId },
                        data: { ...baseImmutable, status: "CANCELLED" },
                        include: { irnRecord: true }
                    });
            }
        });
    }

    private extractIrnInfo(response: any): any {
        if (typeof response.Data === 'string' && response.Data.trim().startsWith('{')) {
            try { return JSON.parse(response.Data); } catch (e) { return null; }
        }
        return response.InfoDtls?.[0]?.Desc ||
            (response as any).Data?.InfoDtls?.[0]?.Desc ||
            (response as any).Data?.[0]?.Desc ||
            (response as any).Data?.Desc ||
            (response as any).Desc ||
            (Array.isArray(response.Data) ? response.Data[0]?.Desc : null);
    }

    private async updateDocumentStatus(tx: Prisma.TransactionClient, docType: DocumentType, docId: string, reason: string) {
        const updateData: any = { immutableAt: new Date(), immutableReason: reason };
        if (docType === "INVOICE") {
            updateData.status = "IRN_GENERATED";
            updateData.irnStatus = "GENERATED";
        } else if (docType === "CREDIT_NOTE" || docType === "DEBIT_NOTE") {
            updateData.status = "ISSUED";
        } else { // TRAVEL_INVOICE
            updateData.irnStatus = "IRN_GENERATED";
        }

        switch (docType) {
            case "INVOICE": return await tx.invoice.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
            case "CREDIT_NOTE": return await tx.creditNote.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
            case "TRAVEL_INVOICE": return await tx.travelInvoice.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
            case "DEBIT_NOTE": return await tx.debitNote.update({ where: { id: docId }, data: updateData, include: { irnRecord: true } });
        }
    }

    private async fetchSimpleDocument(tx: Prisma.TransactionClient, docType: DocumentType, docId: string) {
        switch (docType) {
            case "INVOICE": return await tx.invoice.findUnique({ where: { id: docId } });
            case "CREDIT_NOTE": return await tx.creditNote.findUnique({ where: { id: docId } });
            case "TRAVEL_INVOICE": return await tx.travelInvoice.findUnique({ where: { id: docId } });
            case "DEBIT_NOTE": return await tx.debitNote.findUnique({ where: { id: docId } });
        }
    }
}

export const documentIrnService = new DocumentIrnService();
