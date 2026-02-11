import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { applyAdvancePayment, applyTravelBill, applyTravelInvoice, calculatePoTotal, ensureTravelRecordsForPo } from "../services/travelRecordService";
import { generateTravelInvoicePdf } from "../services/travelPdfService";
import { getIrnService } from "../services/irnService";
import { env } from "../config/env";
import { buildTravelInvoiceIrnPayload } from "../services/irnPayloadBuilder";
import { issueTravelInvoiceWithIrn } from "../services/travelInvoiceService";
import { filterTravelItems, hasTravelService } from "../utils/travelService";

export async function listTravelInvoices(req: Request, res: Response) {
  const { dateFrom, dateTo, employeeId } = req.query as any;
  const filters: any = {};
  if (employeeId) filters.employeeId = employeeId;
  if (dateFrom || dateTo) {
    filters.invoiceDate = {};
    if (dateFrom) filters.invoiceDate.gte = new Date(dateFrom);
    if (dateTo) filters.invoiceDate.lte = new Date(dateTo);
  }

  const invoices = await prisma.travelInvoice.findMany({
    where: filters,
    include: { items: true, employee: true, purchaseOrder: true },
    orderBy: { invoiceDate: "desc" },
  });
  return res.json(invoices);
}

export async function getTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({
    where: { id },
    include: { items: true, employee: true, purchaseOrder: true },
  });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  return res.json(invoice);
}

export async function createTravelInvoice(req: Request, res: Response) {
  const data = req.body as any;
  const trNumber = String(data.trNumber || "").trim();
  if (!trNumber) {
    return res.status(400).json({ message: "Travel invoice number is required" });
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
  if (po.billingType === "REIMBURSEMENT_LIMIT") {
    const used = await prisma.travelInvoice.aggregate({
      where: { poId: po.id, status: { not: "CANCELLED" } },
      _sum: { total: true },
    });
    const limit = Number(po.reimbursementLimit || 0);
    const incomingTotal = Number(data.total || 0);
    if (limit > 0 && Number(used._sum.total || 0) + incomingTotal > limit) {
      return res.status(400).json({ message: "Travel invoice exceeds reimbursement limit for this PO" });
    }
  }
  const employeeAssigned = po.employees?.some((e) => e.employeeId === data.employeeId);
  if (!employeeAssigned) {
    return res.status(400).json({ message: "Employee not assigned to this Purchase Order" });
  }

  const normalizedItems = data.items.map((item: any) => {
    const amount = item.amount && Number(item.amount) > 0 ? Number(item.amount) : Number(item.quantity) * Number(item.rate);
    return {
      ...item,
      amount,
      fromDate: new Date(item.fromDate),
      toDate: new Date(item.toDate),
    };
  });

  const invoice = await prisma.travelInvoice.create({
    data: {
      trNumber,
      poId: data.poId,
      employeeId: data.employeeId,
      invoiceDate: new Date(data.invoiceDate),
      subtotal: data.subtotal,
      cgst: data.cgst,
      sgst: data.sgst,
      total: data.total,
      status: data.status ?? "DRAFT",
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
  const existing = await prisma.travelInvoice.findUnique({ where: { id }, include: { items: true } });
  if (!existing) return res.status(404).json({ message: "Travel invoice not found" });
  if (existing.status === "CANCELLED") {
    return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  }

  const data = req.body as any;
  if (existing.status !== "DRAFT") {
    const metadataWhitelist = new Set(["trNumber", "invoiceDate", "status"]);
    const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
    if (hasDisallowed) {
      return res.status(400).json({ message: "Only non-financial metadata fields can be edited after submission." });
    }

    // Strict lock: if IRN exists, block financial fields but allow status
    if (existing.irn) {
      if (data.trNumber && data.trNumber !== existing.trNumber) {
        return res.status(400).json({ message: "Cannot change Invoice Number after IRN generation." });
      }
      if (data.invoiceDate && new Date(data.invoiceDate).getTime() !== new Date(existing.invoiceDate).getTime()) {
        return res.status(400).json({ message: "Cannot change Invoice Date after IRN generation." });
      }
      if (data.employeeId && data.employeeId !== existing.employeeId) {
        return res.status(400).json({ message: "Cannot change Employee after IRN generation." });
      }
      // Check if items are being modified
      if (data.items) {
        // Ideally we should compare deep equality, but for now, any attempt to send items (which implies update) is blocked if IRN exists.
        // The frontend should not send items if they are disabled.
        // However, existing update logic replaces items. 
        // Let's rely on the fact that if data.items is present, it's an attempt to update.
        // But wait, the frontend might send items even if unchanged?
        // Let's assume strict blocking of "items" field in payload if IRN exists, OR we could check if they are actually different.
        // For safety and detailed requirement "must not be able to add more items", we block updates to items.
        return res.status(400).json({ message: "Cannot change Expense Items after IRN generation." });
      }
    }

    const invoice = await prisma.travelInvoice.update({
      where: { id },
      data: {
        trNumber: data.trNumber ?? existing.trNumber,
        invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
        status: data.status ?? existing.status,
      },
      include: { items: true },
    });

    await logAudit({
      entityType: "TravelInvoice",
      entityId: invoice.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: existing,
      after: { ...invoice, auditReason: "Metadata correction after submission" },
    });

    return res.json(invoice);
  }

  const poId = data.poId ?? existing.poId;
  const employeeId = data.employeeId ?? existing.employeeId;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: { include: { service: true } }, employees: true },
  });
  if (!po) return res.status(400).json({ message: "PO not found" });
  if (!hasTravelService(po)) {
    return res.status(400).json({ message: "Travel invoices require Travel service items on the PO" });
  }
  const employeeAssigned = po.employees?.some((e) => e.employeeId === employeeId);
  if (!employeeAssigned) {
    return res.status(400).json({ message: "Employee not assigned to this Purchase Order" });
  }
  if (po.billingType === "REIMBURSEMENT_LIMIT") {
    const used = await prisma.travelInvoice.aggregate({
      where: { poId: po.id, status: { not: "CANCELLED" }, id: { not: existing.id } },
      _sum: { total: true },
    });
    const limit = Number(po.reimbursementLimit || 0);
    const incomingTotal = Number(data.total ?? existing.total ?? 0);
    if (limit > 0 && Number(used._sum.total || 0) + incomingTotal > limit) {
      return res.status(400).json({ message: "Travel invoice exceeds reimbursement limit for this PO" });
    }
  }

  const normalizedItems = (data.items || existing.items || []).map((item: any) => {
    const amount = item.amount && Number(item.amount) > 0 ? Number(item.amount) : Number(item.quantity) * Number(item.rate);
    return {
      ...item,
      amount,
      fromDate: new Date(item.fromDate),
      toDate: new Date(item.toDate),
    };
  });

  const invoice = await prisma.travelInvoice.update({
    where: { id },
    data: {
      trNumber: data.trNumber ?? existing.trNumber,
      poId,
      employeeId,
      invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
      status: data.status ?? existing.status,
      subtotal: data.subtotal ?? existing.subtotal,
      cgst: data.cgst ?? existing.cgst,
      sgst: data.sgst ?? existing.sgst,
      total: data.total ?? existing.total,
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

  await logAudit({
    entityType: "TravelInvoice",
    entityId: invoice.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: existing,
    after: { ...invoice, auditReason: "Draft travel invoice updated" },
  });

  return res.json(invoice);
}

export async function downloadTravelInvoicePdf(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  if (invoice.status === "CANCELLED") {
    return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  }
  const pdfBuffer = await generateTravelInvoicePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=travel-invoice-${id}.pdf`);
  return res.send(pdfBuffer);
}

const irnService = getIrnService(env.IRN_MODE);

export async function issueTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Travel invoice not found" });
  // if (existing.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  // }
  if (existing.status !== "DRAFT") {
    return res.status(400).json({ message: "Travel invoice already issued" });
  }
  const updated = await issueTravelInvoiceWithIrn(id, async ({ travelInvoice }) => {
    const payload = buildTravelInvoiceIrnPayload({ travelInvoice });
    return await irnService.createDocumentIRN({
      documentType: "TRV",
      documentNumber: travelInvoice.trNumber,
      payload,
    });
  });

  await logAudit({
    entityType: "TravelInvoice",
    entityId: updated.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    after: updated,
  });

  return res.json(updated);
}

export async function cancelTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  if (invoice.status === "CANCELLED") return res.status(400).json({ message: "IRN already cancelled" });
  if (!["SUBMITTED", "ISSUED"].includes(invoice.status) || !invoice.irn) {
    return res.status(400).json({ message: "Travel invoice must be issued before IRN cancellation" });
  }

  await irnService.cancelDocumentIRN({ documentType: "TRV", irn: invoice.irn, reason: "IRN_CANCELLED" });

  const updated = await prisma.travelInvoice.update({
    where: { id },
    data: { status: "CANCELLED", immutableAt: new Date(), immutableReason: "IRN_CANCELLED" },
  });

  await logAudit({
    entityType: "TravelInvoice",
    entityId: updated.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: invoice,
    after: updated,
  });

  return res.json(updated);
}

export async function deleteTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Travel invoice not found" });
  const canDeleteDraft = invoice.status === "DRAFT" && !invoice.irn;
  if (!canDeleteDraft) {
    return res.status(405).json({ message: "Cannot delete travel invoice once IRN is issued or cancelled" });
  }
  await prisma.travelInvoice.delete({ where: { id } });
  return res.json({ message: "Travel invoice deleted" });
}
