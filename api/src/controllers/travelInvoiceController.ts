import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { generateTravelNumber } from "../utils/numbering";
import { applyAdvancePayment, applyTravelBill, applyTravelInvoice, calculatePoTotal, ensureTravelRecordsForPo } from "../services/travelRecordService";
import { generateTravelInvoicePdf } from "../services/travelPdfService";
import { MockIrnService } from "../services/irnService";
import { buildTravelInvoiceIrnPayload } from "../services/irnPayloadBuilder";
import { issueTravelInvoiceWithIrn } from "../services/travelInvoiceService";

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
  const trNumber = data.trNumber || (await generateTravelNumber(new Date(data.invoiceDate)));
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: data.poId },
    include: { items: true, employees: true },
  });
  if (!po) return res.status(400).json({ message: "PO not found" });
  if (po.serviceType !== "TRAVEL") {
    return res.status(400).json({ message: "TR Invoice allowed only for TRAVEL POs" });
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
      status: "DRAFT",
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

  const poTotal = calculatePoTotal(po.items || []);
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
  const metadataWhitelist = new Set(["trNumber", "invoiceDate"]);
  const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
  if (hasDisallowed) {
    return res.status(400).json({ message: "Only non-financial metadata fields can be edited after submission." });
  }

  const invoice = await prisma.travelInvoice.update({
    where: { id },
    data: {
      trNumber: data.trNumber ?? existing.trNumber,
      invoiceDate: data.invoiceDate ? new Date(data.invoiceDate) : existing.invoiceDate,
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

// TODO: Gate MockIrnService behind an environment flag (e.g., IRN_MODE=MOCK) for production safety.
const irnService = new MockIrnService();

export async function issueTravelInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.travelInvoice.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Travel invoice not found" });
  if (existing.status === "CANCELLED") {
    return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  }
  if (existing.status !== "DRAFT") return res.json(existing);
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
  if (invoice.status !== "ISSUED" || !invoice.irn) {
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
  if (invoice.status !== "DRAFT" || invoice.irn) {
    return res.status(405).json({ message: "Submitted documents cannot be deleted. Use cancel instead." });
  }
  await prisma.travelInvoice.delete({ where: { id } });
  return res.json({ message: "Travel invoice deleted" });
}
