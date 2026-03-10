import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, InvoiceStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { env } from "../config/env";
import { generateInvoicePdf } from "../services/pdfService";
import { addTravelInvoiceItem, createInvoiceWithSnapshot, deleteTravelInvoiceItem, submitInvoiceWithIrn, updateInvoiceWithGuard, updateTravelInvoiceItem } from "../services/invoiceService";
import { mapPurchaseOrderItemsToInvoiceItems } from "../services/invoiceItemMapper";
import { hasTravelService, isTravelItem } from "../utils/travelService";

import { documentIrnService } from "../services/documentIrnService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
const S_PREFIX_DOC_REGEX = /^S-[A-Z0-9][A-Z0-9/-]{1,27}$/;

export async function listInvoices(req: Request, res: Response) {
  const { dateFrom, dateTo, status, employeeId, poId, search, billingMonth } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as InvoiceStatus;
  if (employeeId) filters.employeeId = employeeId;
  if (poId) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: poId },
      select: { id: true, parentPoId: true },
    });
    if (po) {
      let rootId = po.id;
      let currentParent = po.parentPoId;
      // Traverse up to root
      while (currentParent) {
        const parent = await prisma.purchaseOrder.findUnique({
          where: { id: currentParent },
          select: { id: true, parentPoId: true },
        });
        if (!parent) break;
        rootId = parent.id;
        currentParent = parent.parentPoId;
      }

      // Collect all family IDs (root + descendants)
      const familyIds = new Set<string>();
      familyIds.add(rootId);
      let frontier = [rootId];

      while (frontier.length > 0) {
        const children = await prisma.purchaseOrder.findMany({
          where: { parentPoId: { in: frontier } },
          select: { id: true },
        });
        const next = children.map((c) => c.id).filter((cid) => !familyIds.has(cid));
        next.forEach((cid) => familyIds.add(cid));
        frontier = next;
      }
      filters.poId = { in: Array.from(familyIds) };
    } else {
      filters.poId = poId;
    }
  }
  if (search) {
    const q = search.trim();
    const searchFilter = {
      OR: [
        { invoiceNumber: { contains: q, mode: "insensitive" } },
        { employee: { name: { contains: q, mode: "insensitive" } } },
        { account: { companyName: { contains: q, mode: "insensitive" } } },
        { purchaseOrder: { poNumber: { contains: q, mode: "insensitive" } } },
        { customPoNumber: { contains: q, mode: "insensitive" } },
      ],
    };
    filters.AND = filters.AND ? [...filters.AND, searchFilter] : [searchFilter];
  }
  if (billingMonth) {
    filters.billingMonth = String(billingMonth).trim();
  }
  if (dateFrom || dateTo) {
    filters.invoiceDate = {};
    if (dateFrom) filters.invoiceDate.gte = new Date(dateFrom);
    if (dateTo) filters.invoiceDate.lte = new Date(dateTo);
  }

  const invoices = await prisma.invoice.findMany({
    where: filters,
    include: { items: true, employee: true, purchaseOrder: true, irnRecord: true, creditNotes: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json(invoices);
}

export async function getInvoice(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({
    where: { id },
    include: {
      items: true,
      travelItems: true,
      employee: true,
      purchaseOrder: true,
      irnRecord: true,
      creditNotes: true,
      debitNotes: true,
      account: true,
      noteApplications: {
        include: {
          creditNote: true,
          debitNote: true,
        },
      },
    },
  });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  const creditNoteTotal = (invoice.creditNotes || [])
    .filter((note) => ["DRAFT", "ISSUED", "ADJUSTED"].includes(note.status))
    .reduce((sum, note) => sum + Number(note.total || 0), 0);
  const debitNoteTotal = (invoice.debitNotes || [])
    .filter((note) => ["DRAFT", "ISSUED"].includes(note.status))
    .reduce((sum, note) => sum + Number((note as any).total || 0), 0);
  const originalTotal = Number(invoice.total || 0);
  const netPayable = Number((originalTotal - creditNoteTotal + debitNoteTotal).toFixed(2));
  return res.json({ ...invoice, originalTotal, creditNoteTotal, debitNoteTotal, netPayable });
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
  if (!S_PREFIX_DOC_REGEX.test(invoiceNumber)) {
    return res.status(400).json({ message: "Invoice number must start with S- and follow format S-2026-001" });
  }
  const result = await createInvoiceWithSnapshot({
    invoiceId: data.invoiceId,
    invoiceNumber,
    invoiceDate: invoiceDate.toISOString(),
    billingMonth: data.billingMonth ?? null,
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
  if (invoice.status !== "DRAFT") {
    return res.status(400).json({ message: "Only draft invoices can be submitted for IRN generation." });
  }
  if (invoice.irnRecord) {
    return res.status(400).json({
      message: `IRN already ${String(invoice.irnRecord.status || "").toLowerCase()}. Generation is not allowed again.`,
    });
  }
  const snapshot = await prisma.invoiceCompanySnapshot.findUnique({ where: { invoiceId: id } });
  if (!snapshot) return res.status(409).json({ message: "Invoice snapshot missing" });

  try {
    const updated = await documentIrnService.submitDocumentForIrn("INVOICE", id, req.user?.id);

    await logAudit({
      entityType: "Invoice",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: invoice,
      after: updated,
    });

    return res.json(updated);
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to submit IRN",
      details: err.details
    });
  }
}

export async function cancelIrn(req: Request, res: Response) {
  const { id } = req.params;
  const { reasonCode, remark } = req.body;

  if (!reasonCode || !remark) {
    return res.status(400).json({ message: "reasonCode and remark are required" });
  }

  try {
    const updated = await documentIrnService.cancelDocumentIrn("INVOICE", id, reasonCode, remark, req.user?.id);

    await logAudit({
      entityType: "Invoice",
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

export async function downloadInvoicePdf(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });
  // if (invoice.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  // }
  const pdfBuffer = await generateInvoicePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=${invoice.invoiceNumber}.pdf`);
  return res.send(pdfBuffer);
}

export async function downloadInvoiceExcel(req: Request, res: Response) {
  const { id } = req.params;
  const invoice = await prisma.invoice.findUnique({ where: { id } });
  if (!invoice) return res.status(404).json({ message: "Invoice not found" });

  const { getInvoiceDto } = require("../services/pdfService");
  const { generateDocumentExcel } = require("../services/excelService");

  const dto = await getInvoiceDto(id);
  const excelBuffer = await generateDocumentExcel(dto);

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename=${invoice.invoiceNumber}.xlsx`);
  return res.send(excelBuffer);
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
  res.setHeader("Content-Disposition", `inline; filename=${invoice.invoiceNumber}.pdf`);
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
