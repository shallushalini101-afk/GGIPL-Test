import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, InvoiceStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { generateInvoiceNumber } from "../utils/numbering";
import { MockIrnService } from "../services/irnService";
import { generateInvoicePdf } from "../services/pdfService";
import { buildIrnPayload } from "../services/irnPayloadBuilder";
import { createInvoiceWithSnapshot, submitInvoiceWithIrn, updateInvoiceWithGuard } from "../services/invoiceService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
// TODO: Gate MockIrnService behind an environment flag (e.g., IRN_MODE=MOCK) for production safety.
const irnService = new MockIrnService();

export async function listInvoices(req: Request, res: Response) {
  const { dateFrom, dateTo, status, employeeId } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as InvoiceStatus;
  if (employeeId) filters.employeeId = employeeId;
  if (dateFrom || dateTo) {
    filters.invoiceDate = {};
    if (dateFrom) filters.invoiceDate.gte = new Date(dateFrom);
    if (dateTo) filters.invoiceDate.lte = new Date(dateTo);
  }

  const invoices = await prisma.invoice.findMany({
    where: filters,
    include: { items: true, employee: true, purchaseOrder: true, irnRecord: true, creditNotes: true },
    orderBy: { invoiceDate: "desc" },
  });
  return res.json(invoices);
}

export async function getInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { items: true, employee: true, purchaseOrder: true, irnRecord: true, creditNotes: true, debitNotes: true, account: true },
  });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  return res.json(invoice);
}

export async function createInvoice(req: Request, res: Response) {
  const data = req.body as any;
  const po = await prisma.purchaseOrder.findUnique({ where: { id: data.poId } });
  if (!po) return res.status(400).json({ message: "PO not found" });

  const invoiceNumber = await generateInvoiceNumber(new Date(data.invoiceDate));
  const result = await createInvoiceWithSnapshot({
    invoiceId: data.invoiceId,
    invoiceNumber,
    invoiceDate: data.invoiceDate,
    poId: data.poId,
    employeeId: data.employeeId,
    accountId: po.accountId,
    status: data.status ?? "DRAFT",
    items: data.items,
    taxType: data.taxType,
    creditNoteApplications: data.creditNoteApplications,
  });
  const invoice = result.invoice;

  await logAudit({
    entityType: "Invoice",
    entityId: invoice.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: invoice,
  });

  for (const adj of result.adjustedCreditNotes || []) {
    await logAudit({
      entityType: "CreditNote",
      entityId: adj.after.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: adj.before,
      after: {
        ...adj.after,
        appliedTaxable: adj.appliedTaxable,
        appliedCgst: adj.appliedCgst,
        appliedSgst: adj.appliedSgst,
        appliedIgst: adj.appliedIgst,
        appliedInvoiceId: invoice.id,
      },
    });
  }

  if (result.poUpdate) {
    await logAudit({
      entityType: "PurchaseOrder",
      entityId: result.poUpdate.after.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: result.poUpdate.before,
      after: result.poUpdate.after,
    });
  }

  return res.status(201).json(invoice);
}

export async function updateInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;
  const result = await updateInvoiceWithGuard(id, data);
  if (result === "NOT_FOUND") return res.status(404).json({ message: "Invoice not found" });
  if (result === "IMMUTABLE") return res.status(400).json({ message: "This record is immutable and cannot be modified" });

  await logAudit({
    entityType: "Invoice",
    entityId: id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: result.before,
    after: result.metadataOnly
      ? { ...result.updated, auditReason: "Metadata correction after submission" }
      : result.updated,
  });

  return res.json(result.updated);
}

export async function submitInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { irnRecord: true },
  });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  if (invoice.status === "CANCELLED") {
    return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  }
  if (invoice.status === "SUBMITTED" || invoice.status === "IRN_GENERATED") return res.json(invoice);
  const snapshot = await prisma.invoiceCompanySnapshot.findUnique({ where: { invoiceId: id } });
  if (!snapshot) return res.status(409).json({ message: "Invoice snapshot missing" });

  let updated;
  try {
    updated = await submitInvoiceWithIrn(id, async (snapshot, fullInvoice) => {
      const payload = buildIrnPayload(snapshot, fullInvoice);
      return await irnService.createDocumentIRN({
        documentType: "INV",
        documentNumber: fullInvoice.invoiceNumber,
        payload,
      });
    });
  } catch (err: any) {
    return res.status(400).json({ message: err.message || "Failed to submit IRN" });
  }

  await logAudit({
    entityType: "Invoice",
    entityId: updated.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: invoice,
    after: updated,
  });

  const irnRecord = await prisma.iRNRecord.findUnique({ where: { invoiceId: updated.id } });
  if (irnRecord) {
    await logAudit({
      entityType: "IRNRecord",
      entityId: irnRecord.id,
      action: AuditAction.CREATE,
      userId: req.user!.id,
      after: irnRecord,
    });
  }

  return res.json(updated);
}

export async function cancelIrn(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: { irnRecord: true },
  });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  if (invoice.status === "CANCELLED") return res.status(400).json({ message: "IRN already cancelled" });
  if (!invoice.irnRecord) return res.status(404).json({ message: "IRN not found" });
  if (invoice.status !== "IRN_GENERATED") {
    return res.status(400).json({ message: "Invoice must be issued before IRN cancellation" });
  }

  await irnService.cancelDocumentIRN({ documentType: "INV", irn: invoice.irnRecord.irnNumber, reason: "IRN_CANCELLED" });

  const updatedIrn = await prisma.iRNRecord.update({
    where: { invoiceId: invoice.id },
    data: { status: "CANCELLED" },
  });
  await prisma.invoice.update({
    where: { id: invoice.id },
    data: { irnStatus: "CANCELLED", status: "CANCELLED", immutableAt: new Date(), immutableReason: "IRN_CANCELLED" },
  });

  await logAudit({
    entityType: "IRNRecord",
    entityId: updatedIrn.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: invoice.irnRecord,
    after: updatedIrn,
  });

  return res.json(updatedIrn);
}

export async function downloadInvoicePdf(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  if (invoice.status === "CANCELLED") {
    return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  }
  const pdfBuffer = await generateInvoicePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=invoice-${id}.pdf`);
  return res.send(pdfBuffer);
}

export async function deleteInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  if (invoice.status !== "DRAFT" || invoice.irnRecord) {
    return res.status(405).json({ message: "Submitted documents cannot be deleted. Use cancel instead." });
  }
  await prisma.invoice.delete({ where: { id } });
  return res.json({ message: "Invoice deleted" });
}
