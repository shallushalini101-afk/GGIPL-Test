import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, InvoiceStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { getIrnService } from "../services/irnService";
import { env } from "../config/env";
import { generateInvoicePdf } from "../services/pdfService";
import { buildIrnPayload } from "../services/irnPayloadBuilder";
import { addTravelInvoiceItem, createInvoiceWithSnapshot, deleteTravelInvoiceItem, submitInvoiceWithIrn, updateInvoiceWithGuard, updateTravelInvoiceItem } from "../services/invoiceService";
import { mapPurchaseOrderItemsToInvoiceItems } from "../services/invoiceItemMapper";
import { hasTravelService, isTravelItem } from "../utils/travelService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
const irnService = getIrnService(env.IRN_MODE);

export async function listInvoices(req: Request, res: Response) {
  const { dateFrom, dateTo, status, employeeId, poId, search } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as InvoiceStatus;
  if (employeeId) filters.employeeId = employeeId;
  if (poId) filters.poId = poId;
  if (search) {
    const q = search.trim();
    const searchFilter = {
      OR: [
        { invoiceNumber: { contains: q, mode: "insensitive" } },
        { employee: { name: { contains: q, mode: "insensitive" } } },
        { account: { companyName: { contains: q, mode: "insensitive" } } },
        { purchaseOrder: { poNumber: { contains: q, mode: "insensitive" } } },
      ],
    };
    filters.AND = filters.AND ? [...filters.AND, searchFilter] : [searchFilter];
  }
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
    include: { items: true, travelItems: true, employee: true, purchaseOrder: true, irnRecord: true, creditNotes: true, debitNotes: true, account: true },
  });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  const creditNoteTotal = (invoice.creditNotes || [])
    .filter((note) => ["DRAFT", "ISSUED", "ADJUSTED"].includes(note.status))
    .reduce((sum, note) => sum + Number(note.total || 0), 0);
  const originalTotal = Number(invoice.total || 0);
  const netPayable = Number((originalTotal - creditNoteTotal).toFixed(2));
  return res.json({ ...invoice, originalTotal, creditNoteTotal, netPayable });
}

export async function addInvoiceTravelItem(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;
  try {
    const result = await addTravelInvoiceItem(id, data);
    return res.status(201).json(result);
  } catch (err: any) {
    const status = err?.status || 400;
    return res.status(status).json({ message: err.message || "Failed to add travel item" });
  }
}

export async function updateInvoiceTravelItem(req: Request, res: Response) {
  const { id, itemId } = req.params;
  const data = req.body as any;
  try {
    const result = await updateTravelInvoiceItem(id, itemId, data);
    return res.json(result);
  } catch (err: any) {
    const status = err?.status || 400;
    return res.status(status).json({ message: err.message || "Failed to update travel item" });
  }
}

export async function deleteInvoiceTravelItem(req: Request, res: Response) {
  const { id, itemId } = req.params;
  try {
    const result = await deleteTravelInvoiceItem(id, itemId);
    return res.json(result);
  } catch (err: any) {
    const status = err?.status || 400;
    return res.status(status).json({ message: err.message || "Failed to delete travel item" });
  }
}

export async function createInvoice(req: Request, res: Response) {
  const data = req.body as any;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: data.poId },
    include: { items: { include: { service: true } } },
  });
  if (!po) return res.status(400).json({ message: "PO not found" });
  if (po.projectStatus === "CANCELLED") {
    return res.status(400).json({ message: "Project is cancelled. Action blocked." });
  }
  const isLegacySuperseded = (po.status as string) === "SUPERSEDED";
  if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(po.status) && !po.supersededByPoId && !isLegacySuperseded) {
    return res.status(400).json({ message: "Invoices can only be created for active or superseded POs" });
  }
  const invoiceDate = new Date(data.invoiceDate);
  const today = new Date();
  if (Number.isNaN(invoiceDate.getTime())) {
    return res.status(400).json({ message: "Invalid invoice date" });
  }
  if (invoiceDate > today) {
    return res.status(400).json({ message: "Invoice date cannot be in the future" });
  }
  if (po.poDate && po.poDate > invoiceDate) {
    return res.status(400).json({ message: "PO date cannot be after invoice date" });
  }

  let items = data.items;
  if (!items || items.length === 0) {
    const nonTravelPoItems = (po.items || []).filter((item: any) => !isTravelItem({ description: item.description, service: item.service }));
    items = mapPurchaseOrderItemsToInvoiceItems(nonTravelPoItems);
  }
  if (hasTravelService(po)) {
    const containsTravel = (items || []).some((item: any) => isTravelItem({ description: item.description }));
    if (containsTravel) {
      return res.status(400).json({ message: "Travel items must be invoiced from the Travel Invoices page" });
    }
    if (!items || items.length < 1) {
      return res.status(400).json({ message: "This PO has only Travel items. Use the Travel Invoices page." });
    }
  }
  if (!items || items.length < 1) {
    return res.status(400).json({ message: "Invoice must contain at least one item" });
  }
  const missingHsn = (items || []).some((i: any) => !i.hsnSac || String(i.hsnSac).trim().length === 0);
  if (missingHsn) {
    return res.status(400).json({ message: "Invoice item HSN/SAC is required" });
  }

  const invoiceNumber = String(data.invoiceNumber || "").trim().toUpperCase();
  if (!invoiceNumber) {
    return res.status(400).json({ message: "Invoice number is required" });
  }
  const result = await createInvoiceWithSnapshot({
    invoiceId: data.invoiceId,
    invoiceNumber,
    invoiceDate: invoiceDate.toISOString(),
    poId: data.poId,
    employeeId: data.employeeId,
    accountId: po.accountId,
    status: data.status ?? "DRAFT",
    items,
    taxType: data.taxType,
    servicePeriodFrom: data.servicePeriodFrom,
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

  await irnService.cancelDocumentIRN({ documentType: "INV", irn: invoice.irnRecord.irnNumber!, reason: "IRN_CANCELLED" });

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
  // if (invoice.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  // }
  const pdfBuffer = await generateInvoicePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=invoice-${id}.pdf`);
  return res.send(pdfBuffer);
}

export async function regenerateInvoicePdf(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  if (invoice.status !== "DRAFT") {
    return res.status(400).json({ message: "PDF regeneration is only allowed for draft invoices." });
  }
  if (invoice.irnRecord) {
    return res.status(400).json({ message: "IRN already generated. Draft PDFs cannot be regenerated." });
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
  const canDeleteDraft = invoice.status === "DRAFT" && !invoice.irnRecord;
  if (!canDeleteDraft) {
    return res.status(405).json({ message: "Cannot delete invoice once IRN is issued or cancelled" });
  }
  await prisma.invoice.delete({ where: { id } });
  return res.json({ message: "Invoice deleted" });
}
