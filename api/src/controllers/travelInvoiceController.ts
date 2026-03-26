import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, InvoiceInternalStatus, TravelInvoiceIrnStatus, TravelInvoiceStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { applyAdvancePayment, applyTravelBill, applyTravelInvoice, calculatePoTotal, ensureTravelRecordsForPo } from "../services/travelRecordService";
import { generateTravelInvoicePdf } from "../services/travelPdfService";
import { documentIrnService } from "../services/documentIrnService";
import { filterTravelItems, hasTravelService } from "../utils/travelService";
import { replaceDocumentNoteApplications } from "../services/noteApplicationService";

const INTERNAL_WORKFLOW_STATUSES = new Set(["DRAFT", "SUBMITTED", "PAID", "REJECTED", "CANCELLED"]);
const IRN_WORKFLOW_STATUSES = new Set(["IRN_DRAFT", "IRN_GENERATED", "IRN_CANCELLED"]);
const S_PREFIX_DOC_REGEX = /^S-[A-Z0-9][A-Z0-9/-]{1,27}$/;
const TRAVEL_CGST_RATE = 9;
const TRAVEL_SGST_RATE = 9;

function resolveInternalStatus(data: any, fallback: InvoiceInternalStatus = "DRAFT"): InvoiceInternalStatus {
  const next = String(data?.internalStatus ?? data?.status ?? fallback) as InvoiceInternalStatus;
  if (!INTERNAL_WORKFLOW_STATUSES.has(next)) {
    throw new Error("INTERNAL_STATUS_INVALID");
  }
  return next;
}

function resolveIrnStatus(data: any, fallback: TravelInvoiceIrnStatus = "IRN_DRAFT"): TravelInvoiceIrnStatus {
  const next = String(data?.irnStatus ?? fallback) as TravelInvoiceIrnStatus;
  if (!IRN_WORKFLOW_STATUSES.has(next)) {
    throw new Error("IRN_STATUS_INVALID");
  }
  return next;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function normalizeTravelItem(item: any) {
  const quantity = round2(Number(item.quantity ?? 1));
  const safeQuantity = quantity > 0 ? quantity : 1;
  const rawRate = Number(item.rate);
  const hasRate = Number.isFinite(rawRate);
  const rawAmount = Number(item.amount);
  const hasAmount = Number.isFinite(rawAmount) && rawAmount > 0;
  const amount = hasAmount ? round2(rawAmount) : round2(safeQuantity * (hasRate ? rawRate : 0));
  const rate = hasRate ? round2(rawRate) : round2(safeQuantity > 0 ? amount / safeQuantity : 0);

  return {
    ...item,
    mode: String(item.mode ?? "").trim(),
    quantity: safeQuantity,
    rate,
    amount,
    fromDate: new Date(item.fromDate),
    toDate: new Date(item.toDate),
  };
}

function normalizeDiscountPercent(value: unknown) {
  const parsed = Number(value ?? 0);
  if (!Number.isFinite(parsed)) return 0;
  return Math.max(0, Math.min(100, round2(parsed)));
}

function computeDiscountedTravelTotal(
  subtotal: number,
  enabled: boolean,
  percent: number,
  cgstRatePercent: number,
  sgstRatePercent: number,
  cgstAdjustment = 0,
  sgstAdjustment = 0
) {
  const safePercent = normalizeDiscountPercent(percent);
  const handlingDiscountAmount = enabled ? round2((Number(subtotal || 0) * safePercent) / 100) : 0;
  const taxableWithHandling = round2(Number(subtotal || 0) + handlingDiscountAmount);
  const baseCgst = round2((taxableWithHandling * Number(cgstRatePercent || 0)) / 100);
  const baseSgst = round2((taxableWithHandling * Number(sgstRatePercent || 0)) / 100);
  const cgst = round2(baseCgst + Number(cgstAdjustment || 0));
  const sgst = round2(baseSgst + Number(sgstAdjustment || 0));
  if (cgst < 0 || sgst < 0) {
    throw new Error("Adjusted GST cannot be negative");
  }
  const totalTax = round2(cgst + sgst);
  const grossTotal = round2(taxableWithHandling + totalTax);
  const total = grossTotal;
  return { grossTotal, handlingDiscountAmount, total, handlingDiscountPercent: safePercent, cgst, sgst };
}

export async function listTravelInvoices(req: Request, res: Response) {
  const { dateFrom, dateTo, employeeId, billingMonth } = req.query as any;
  const filters: any = {};
  if (employeeId) filters.employeeId = employeeId;
  if (billingMonth) filters.billingMonth = String(billingMonth).trim();
  if (dateFrom || dateTo) {
    filters.invoiceDate = {};
    if (dateFrom) filters.invoiceDate.gte = new Date(dateFrom);
    if (dateTo) filters.invoiceDate.lte = new Date(dateTo);
  }

  const { search } = req.query as any;
  if (search) {
    const q = search.trim();
    const searchFilter = {
      OR: [
        { trNumber: { contains: q, mode: "insensitive" } },
        { employee: { name: { contains: q, mode: "insensitive" } } },
        { purchaseOrder: { poNumber: { contains: q, mode: "insensitive" } } },
        { customPoNumber: { contains: q, mode: "insensitive" } },
      ],
    };
    filters.AND = filters.AND ? [...filters.AND, searchFilter] : [searchFilter];
  }

  const invoices = await prisma.travelInvoice.findMany({
    where: filters,
    include: { items: true, employee: true, purchaseOrder: true, irnRecord: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json(invoices);
}

export async function getTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({
    where: { id },
    include: {
      items: true,
      employee: true,
      purchaseOrder: true,
      irnRecord: true,
      noteApplications: {
        include: {
          creditNote: true,
          debitNote: true,
        },
      },
    },
  });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  return res.json(invoice);
}

export async function createTravelInvoice(req: Request, res: Response) {
  const data = req.body as any;
  const handlingDiscountEnabled = Boolean(data.handlingDiscountEnabled);
  const handlingDiscountPercent = normalizeDiscountPercent(data.handlingDiscountPercent);
  let internalStatus: InvoiceInternalStatus = "DRAFT";
  let irnStatus: TravelInvoiceIrnStatus = "IRN_DRAFT";
  try {
    internalStatus = resolveInternalStatus(data, "DRAFT");
    irnStatus = resolveIrnStatus(data, "IRN_DRAFT");
  } catch (err: any) {
    if (err?.message === "INTERNAL_STATUS_INVALID") {
      return res.status(400).json({ message: "internalStatus must be one of DRAFT, SUBMITTED, PAID, REJECTED, CANCELLED" });
    }
    return res.status(400).json({ message: "irnStatus must be one of IRN_DRAFT, IRN_GENERATED, IRN_CANCELLED" });
  }
  if (irnStatus !== "IRN_DRAFT") {
    return res.status(400).json({ message: "irnStatus is system-controlled and must be IRN_DRAFT at creation time." });
  }
  const trNumber = String(data.trNumber || "").trim().toUpperCase();
  if (!trNumber) {
    return res.status(400).json({ message: "Travel invoice number is required" });
  }
  if (!S_PREFIX_DOC_REGEX.test(trNumber)) {
    return res.status(400).json({ message: "Travel invoice number must start with S- and follow format S-2026-001" });
  }
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: data.poId },
    include: { items: { include: { service: true } }, employees: true },
  });
  if (!po) return res.status(400).json({ message: "PO not found" });
  if (po.projectStatus === "CANCELLED") {
    return res.status(400).json({ message: "Project is cancelled. Action blocked." });
  }
  const isLegacySuperseded = (po.status as string) === "SUPERSEDED";
  if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po.status) && !po.supersededByPoId && !isLegacySuperseded) {
    return res.status(400).json({ message: "Travel invoices can only be created for active or superseded POs" });
  }
  if (!hasTravelService(po)) {
    return res.status(400).json({ message: "Travel invoices require Travel service items on the PO" });
  }
  if (po.items.some(i => i.billingType === "REIMBURSEMENT_LIMIT")) {
    const used = await prisma.travelInvoice.aggregate({
      where: { poId: po.id, internalStatus: { not: "CANCELLED" } },
      _sum: { total: true },
    });
    const limit = Number(po.reimbursementLimit || 0);
    const incomingTotal = Number(data.total || 0);
    if (limit > 0 && Number(used._sum.total || 0) + incomingTotal > limit) {
      return res.status(400).json({ message: "Travel invoice exceeds reimbursement limit for this PO" });
    }
  }
  const gstCgstRate = TRAVEL_CGST_RATE;
  const gstSgstRate = TRAVEL_SGST_RATE;
  const normalizedItems = data.items.map(normalizeTravelItem);

  const invoice = await prisma.$transaction(async (tx) => {
    let created = await tx.travelInvoice.create({
      data: {
        trNumber,
        poId: data.poId,
        customPoNumber: data.customPoNumber ?? null,
        employeeId: data.employeeId,
        invoiceDate: new Date(data.invoiceDate),
        billingMonth: data.billingMonth ?? null,
        subtotal: data.subtotal,
        cgst: data.cgst,
        sgst: data.sgst,
        total: data.total,
        handlingDiscountEnabled,
        handlingDiscountPercent,
        handlingDiscountAmount: Number(data.handlingDiscountAmount ?? 0),
        status: internalStatus as unknown as TravelInvoiceStatus,
        internalStatus,
        irnStatus,
        advancePaid: data.advancePaid ?? 0,
        billsSubmitted: data.billsSubmitted ?? 0,
        billsPendingSubmission: data.billsPendingSubmission ?? 0,
        amendmentNeeded: data.amendmentNeeded ?? 0,
        invoicesRaised: data.invoicesRaised ?? 0,
        billsNotYetInvoiced: data.billsNotYetInvoiced ?? 0,
        poBalanceRemaining: data.poBalanceRemaining ?? 0,
        items: { create: normalizedItems },
      },
      include: { items: true, purchaseOrder: true, employee: true },
    });

    const adjustmentTotals = await replaceDocumentNoteApplications(tx, {
      travelInvoiceId: created.id,
      poId: data.poId,
      targetTaxType: "CGST_SGST",
      creditNoteApplications: (data.creditNoteApplications || []).map((a: any) => ({
        noteId: a.creditNoteId,
        applyTaxable: Number(a.applyTaxable || 0),
      })),
      debitNoteApplications: (data.debitNoteApplications || []).map((a: any) => ({
        noteId: a.debitNoteId,
        applyTaxable: Number(a.applyTaxable || 0),
      })),
    });
    const baseSubtotal = Number(data.subtotal ?? created.subtotal ?? 0);
    const { handlingDiscountAmount, total: finalTotal, handlingDiscountPercent: safePercent, cgst: recomputedCgst, sgst: recomputedSgst } = computeDiscountedTravelTotal(
      baseSubtotal,
      handlingDiscountEnabled,
      handlingDiscountPercent,
      gstCgstRate,
      gstSgstRate,
      Number((-adjustmentTotals.creditCgst + adjustmentTotals.debitCgst).toFixed(2)),
      Number((-adjustmentTotals.creditSgst + adjustmentTotals.debitSgst).toFixed(2))
    );
    created = await tx.travelInvoice.update({
      where: { id: created.id },
      data: {
        cgst: recomputedCgst,
        sgst: recomputedSgst,
        total: finalTotal,
        handlingDiscountEnabled,
        handlingDiscountPercent: safePercent,
        handlingDiscountAmount,
      },
      include: { items: true, purchaseOrder: true, employee: true },
    });
    return created;
  });

  const travelItems = filterTravelItems(po.items || [], po.serviceType);
  const poTotal = calculatePoTotal(travelItems || []);
  await ensureTravelRecordsForPo({
    poId: po.id,
    employeeIds: [data.employeeId],
    totalAllowedAmount: poTotal,
  });
  const advancePaid = Number(data.advancePaid ?? 0);
  const billsSubmitted = Number(data.billsSubmitted ?? 0);
  const invoicesRaised = Number(data.invoicesRaised ?? invoice.total ?? 0);
  const effectiveBillsSubmitted = billsSubmitted > 0 ? billsSubmitted : invoicesRaised;

  if (advancePaid > 0) {
    await applyAdvancePayment({ poId: po.id, employeeId: data.employeeId, amount: advancePaid });
  }
  if (effectiveBillsSubmitted > 0) {
    await applyTravelBill({ poId: po.id, employeeId: data.employeeId, amount: effectiveBillsSubmitted });
  }
  if (invoicesRaised > 0) {
    await applyTravelInvoice({ poId: po.id, employeeId: data.employeeId, amount: invoicesRaised });
  }

  await logAudit({
    entityType: "TravelInvoice",
    entityId: invoice.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: invoice,
  });

  return res.status(201).json(invoice);
}

export async function updateTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.travelInvoice.findUnique({ where: { id }, include: { items: true, irnRecord: true, noteApplications: true } });
  if (!existing) return res.status(404).json({ message: "Travel invoice not found" });

  const data = req.body as any;
  let nextInternalStatus: InvoiceInternalStatus = existing.internalStatus;
  if (data.internalStatus != null || data.status != null) {
    try {
      nextInternalStatus = resolveInternalStatus(data, existing.internalStatus);
    } catch {
      return res.status(400).json({ message: "internalStatus must be one of DRAFT, SUBMITTED, PAID, REJECTED, CANCELLED" });
    }
  }
  if (data.irnStatus != null) {
    return res.status(400).json({ message: "irnStatus is system-controlled and cannot be updated manually." });
  }

  if (existing.irnRecord) {
    const billsOnlyWhitelist = new Set(["status", "internalStatus", "billsSubmitted", "billsPendingSubmission", "billsNotYetInvoiced", "customPoNumber", "billingMonth", "poId", "employeeId", "invoiceDate"]);
    const hasDisallowed = Object.keys(data).some((key) => !billsOnlyWhitelist.has(key));
    if (hasDisallowed) {
      return res.status(400).json({ message: "Only internalStatus, billsSubmitted, billsPendingSubmission, billsNotYetInvoiced, PO and Employee can be edited after IRN generation." });
    }

    const invoice = await prisma.travelInvoice.update({
      where: { id },
      data: {
        status: nextInternalStatus as unknown as TravelInvoiceStatus,
        internalStatus: nextInternalStatus,
        billingMonth: data.billingMonth !== undefined ? data.billingMonth : existing.billingMonth,
        billsSubmitted: data.billsSubmitted ?? existing.billsSubmitted,
        billsPendingSubmission: data.billsPendingSubmission ?? existing.billsPendingSubmission,
        billsNotYetInvoiced: data.billsNotYetInvoiced ?? existing.billsNotYetInvoiced,
        customPoNumber: data.customPoNumber !== undefined ? data.customPoNumber : existing.customPoNumber,
        poId: data.poId !== undefined ? data.poId : existing.poId,
        employeeId: data.employeeId !== undefined ? data.employeeId : existing.employeeId,
        invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
      },
      include: { items: true },
    });

    // Special Sync for Travel Records if PO/Employee changed
    const finalPoId = data.poId || existing.poId;
    const finalEmpId = data.employeeId || existing.employeeId;
    if (finalPoId !== existing.poId || finalEmpId !== existing.employeeId) {
      const po = await prisma.purchaseOrder.findUnique({ where: { id: finalPoId }, include: { items: { include: { service: true } } } });
      if (po && hasTravelService(po)) {
        const travelPoItems = filterTravelItems(po.items || [], po.serviceType);
        const poTotal = calculatePoTotal(travelPoItems || []);
        await ensureTravelRecordsForPo({ poId: finalPoId, employeeIds: [finalEmpId], totalAllowedAmount: poTotal });
        await applyTravelInvoice({ poId: finalPoId, employeeId: finalEmpId, amount: Number(invoice.total || 0) });
        // NOTE: Cleanup old PO linkage if necessary, but consolidation usually handles it
      }
    }

    await logAudit({
      entityType: "TravelInvoice",
      entityId: invoice.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: existing,
      after: { ...invoice, auditReason: "Internal PO/Tracking correction after IRN" },
    });

    return res.json(invoice);
  }

  const poId = data.poId ?? existing.poId;
  const handlingDiscountEnabled =
    data.handlingDiscountEnabled == null ? Boolean(existing.handlingDiscountEnabled) : Boolean(data.handlingDiscountEnabled);
  const handlingDiscountPercent =
    data.handlingDiscountPercent == null
      ? normalizeDiscountPercent(existing.handlingDiscountPercent)
      : normalizeDiscountPercent(data.handlingDiscountPercent);
  if (data.trNumber != null) {
    const nextTrNumber = String(data.trNumber || "").trim().toUpperCase();
    if (!S_PREFIX_DOC_REGEX.test(nextTrNumber)) {
      return res.status(400).json({ message: "Travel invoice number must start with S- and follow format S-2026-001" });
    }
  }
  const employeeId = data.employeeId ?? existing.employeeId;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: { include: { service: true } }, employees: true },
  });
  if (!po) return res.status(400).json({ message: "PO not found" });
  if (!hasTravelService(po)) {
    return res.status(400).json({ message: "Travel invoices require Travel service items on the PO" });
  }
  if (po.items.some(i => i.billingType === "REIMBURSEMENT_LIMIT")) {
    const used = await prisma.travelInvoice.aggregate({
      where: { poId: po.id, internalStatus: { not: "CANCELLED" }, id: { not: existing.id } },
      _sum: { total: true },
    });
    const limit = Number(po.reimbursementLimit || 0);
    const incomingTotal = Number(data.total ?? existing.total ?? 0);
    if (limit > 0 && Number(used._sum.total || 0) + incomingTotal > limit) {
      return res.status(400).json({ message: "Travel invoice exceeds reimbursement limit for this PO" });
    }
  }
  const gstCgstRate = TRAVEL_CGST_RATE;
  const gstSgstRate = TRAVEL_SGST_RATE;

  const normalizedItems = (data.items || existing.items || []).map(normalizeTravelItem);

  const invoice = await prisma.$transaction(async (tx) => {
    const adjustmentTotals = await replaceDocumentNoteApplications(tx, {
      travelInvoiceId: id,
      poId,
      targetTaxType: "CGST_SGST",
      creditNoteApplications: (data.creditNoteApplications || []).map((a: any) => ({
        noteId: a.creditNoteId,
        applyTaxable: Number(a.applyTaxable || 0),
      })),
      debitNoteApplications: (data.debitNoteApplications || []).map((a: any) => ({
        noteId: a.debitNoteId,
        applyTaxable: Number(a.applyTaxable || 0),
      })),
    });

    const baseSubtotal = Number(data.subtotal ?? existing.subtotal ?? 0);
    const { handlingDiscountAmount, total: finalTotal, handlingDiscountPercent: safePercent, cgst: recomputedCgst, sgst: recomputedSgst } = computeDiscountedTravelTotal(
      baseSubtotal,
      handlingDiscountEnabled,
      handlingDiscountPercent,
      gstCgstRate,
      gstSgstRate,
      Number((-adjustmentTotals.creditCgst + adjustmentTotals.debitCgst).toFixed(2)),
      Number((-adjustmentTotals.creditSgst + adjustmentTotals.debitSgst).toFixed(2))
    );

    return tx.travelInvoice.update({
      where: { id },
      data: {
        trNumber: data.trNumber ?? existing.trNumber,
        poId,
        customPoNumber: data.customPoNumber !== undefined ? data.customPoNumber : existing.customPoNumber,
        employeeId,
        invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
        billingMonth: data.billingMonth !== undefined ? data.billingMonth : existing.billingMonth,
        status: nextInternalStatus as unknown as TravelInvoiceStatus,
        internalStatus: nextInternalStatus,
        irnStatus: existing.irnStatus,
        subtotal: baseSubtotal,
        cgst: recomputedCgst,
        sgst: recomputedSgst,
        total: finalTotal,
        handlingDiscountEnabled,
        handlingDiscountPercent: safePercent,
        handlingDiscountAmount,
        advancePaid: data.advancePaid ?? existing.advancePaid,
        billsSubmitted: data.billsSubmitted ?? existing.billsSubmitted,
        billsPendingSubmission: data.billsPendingSubmission ?? existing.billsPendingSubmission,
        amendmentNeeded: data.amendmentNeeded ?? existing.amendmentNeeded,
        invoicesRaised: data.invoicesRaised ?? existing.invoicesRaised,
        billsNotYetInvoiced: data.billsNotYetInvoiced ?? existing.billsNotYetInvoiced,
        poBalanceRemaining: data.poBalanceRemaining ?? existing.poBalanceRemaining,
        items: {
          deleteMany: {},
          create: normalizedItems,
        },
      },
      include: { items: true },
    });
  });

  // Sync for Draft updates as well
  if (invoice.poId !== existing.poId || invoice.employeeId !== existing.employeeId) {
    const travelPoItems = filterTravelItems(po.items || [], po.serviceType);
    const poTotal = calculatePoTotal(travelPoItems || []);
    await ensureTravelRecordsForPo({ poId: invoice.poId, employeeIds: [invoice.employeeId], totalAllowedAmount: poTotal });
    await applyTravelInvoice({ poId: invoice.poId, employeeId: invoice.employeeId, amount: Number(invoice.total || 0) });
  }

  await logAudit({
    entityType: "TravelInvoice",
    entityId: invoice.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: existing,
    after: { ...invoice, auditReason: "Travel invoice updated" },
  });

  return res.json(invoice);
}

export async function downloadTravelInvoicePdf(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  // if (invoice.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  // }
  const pdfBuffer = await generateTravelInvoicePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=${invoice.trNumber}.pdf`);
  return res.send(pdfBuffer);
}

export async function downloadTravelInvoiceExcel(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });

  const { getTravelInvoiceDto } = require("../services/travelPdfService");
  const { generateDocumentExcel } = require("../services/excelService");

  const dto = await getTravelInvoiceDto(id);
  const excelBuffer = await generateDocumentExcel(dto);

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename=${invoice.trNumber}.xlsx`);
  return res.send(excelBuffer);
}


export async function issueTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const updated = await documentIrnService.submitDocumentForIrn("TRAVEL_INVOICE", id, req.user?.id);

    await logAudit({
      entityType: "TravelInvoice",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: updated,
    });

    return res.json(updated);
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to issue travel invoice",
      details: err.details
    });
  }
}

export async function cancelTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const { reasonCode, remark } = req.body;

  if (!reasonCode || !remark) {
    return res.status(400).json({ message: "reasonCode and remark are required" });
  }

  try {
    const updated = await documentIrnService.cancelDocumentIrn("TRAVEL_INVOICE", id, reasonCode, remark, req.user?.id);

    await logAudit({
      entityType: "TravelInvoice",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: updated,
    });

    return res.json(updated);
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to cancel IRN",
      details: err.details
    });
  }
}

export async function deleteTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  const canDeleteDraft = invoice.irnStatus === "IRN_DRAFT" && !invoice.irnRecord;
  if (!canDeleteDraft) {
    return res.status(405).json({ message: "Cannot delete travel invoice once IRN is issued or cancelled" });
  }
  await prisma.travelInvoice.delete({ where: { id } });
  return res.json({ message: "Travel invoice deleted" });
}
