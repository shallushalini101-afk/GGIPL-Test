import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, CreditNoteStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { generateCreditNoteNumber } from "../utils/numbering";
import { env } from "../config/env";
import { generateCreditNotePdf } from "../services/pdfService";
import { createCreditNote, updateCreditNoteWithGuard } from "../services/creditNoteService";

import { documentIrnService } from "../services/documentIrnService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */

function withTotals(note: any) {
  const total = Number(note.taxableAmount || 0) + Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0);
  return { ...note, total: Number(total.toFixed(2)) };
}

function withRemaining(note: any) {
  const remainingTaxable = Number(note.taxableAmount) - Number(note.adjustedTaxableAmount || 0);
  const remainingCgst = Number(note.cgst) - Number(note.adjustedCgst || 0);
  const remainingSgst = Number(note.sgst) - Number(note.adjustedSgst || 0);
  const remainingIgst = Number(note.igst || 0) - Number(note.adjustedIgst || 0);
  const taxType = Number(note.igst || 0) > 0 ? "IGST" : "CGST+SGST";
  return {
    ...note,
    remainingTaxable: Number(remainingTaxable.toFixed(2)),
    remainingCgst: Number(remainingCgst.toFixed(2)),
    remainingSgst: Number(remainingSgst.toFixed(2)),
    remainingIgst: Number(remainingIgst.toFixed(2)),
    taxType,
  };
}

export async function listCreditNotes(req: Request, res: Response) {
  const { status, invoiceId } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as CreditNoteStatus;
  if (invoiceId) filters.invoiceId = invoiceId;

  const notes = await prisma.creditNote.findMany({
    where: filters,
    include: {
      items: true,
      irnRecord: true,
      invoice: { select: { id: true, invoiceNumber: true, poId: true, purchaseOrder: { select: { id: true, poNumber: true } } } },
    },
    orderBy: { createdAt: "desc" },
  });
  return res.json(notes.map((note) => {
    const decorated = withRemaining(withTotals(note));
    const invoiceNumber = note.invoice?.invoiceNumber || null;
    const poNumber = note.poNumber || note.invoice?.purchaseOrder?.poNumber || null;
    const poId = note.invoice?.purchaseOrder?.id || note.invoice?.poId || null;
    return { ...decorated, invoiceNumber, poNumber, poId };
  }));
}

export async function getCreditNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.creditNote.findUnique({
    where: { id },
    include: { items: true, irnRecord: true },
  });
  if (!note) return res.status(404).json({ message: "Credit note not found" });

  const audits = await prisma.auditLog.findMany({
    where: { entityType: "CreditNote", entityId: id, action: AuditAction.UPDATE },
    orderBy: { timestamp: "desc" },
  });
  const rawAdjustments = audits
    .map((entry) => ({ entry, after: entry.after as any }))
    .filter((row) => row.after?.appliedInvoiceId);
  const invoiceIds = Array.from(new Set(rawAdjustments.map((row) => row.after.appliedInvoiceId)));
  const invoices = invoiceIds.length > 0
    ? await prisma.invoice.findMany({ where: { id: { in: invoiceIds } }, select: { id: true, invoiceNumber: true, invoiceDate: true } })
    : [];
  const invoiceMap = new Map(invoices.map((inv) => [inv.id, inv]));
  const adjustments = rawAdjustments.map((row) => {
    const invoice = invoiceMap.get(row.after.appliedInvoiceId);
    return {
      invoiceId: row.after.appliedInvoiceId,
      invoiceNumber: invoice?.invoiceNumber || "-",
      invoiceDate: invoice?.invoiceDate ? invoice.invoiceDate.toISOString().slice(0, 10) : "-",
      appliedTaxable: Number(row.after.appliedTaxable || 0),
      appliedCgst: Number(row.after.appliedCgst || 0),
      appliedSgst: Number(row.after.appliedSgst || 0),
      appliedIgst: Number(row.after.appliedIgst || 0),
      timestamp: row.entry.timestamp.toISOString(),
    };
  });

  return res.json({ ...withRemaining(withTotals(note)), adjustments });
}

export async function createCreditNoteHandler(req: Request, res: Response) {
  const data = req.body as any;
  if (data.items) {
    return res.status(400).json({ message: "Credit notes are amount-based. Items are not supported." });
  }
  const invoice = await prisma.invoice.findUnique({
    where: { id: data.invoiceId },
    include: { purchaseOrder: true },
  });
  if (!invoice) return res.status(400).json({ message: "Invoice not found" });

  const poNumber = data.poNumber || invoice.purchaseOrder?.poNumber;
  const poDate = data.poDate || invoice.purchaseOrder?.poDate?.toISOString().slice(0, 10);
  if (!poNumber || !poDate) {
    return res.status(400).json({ message: "PO number and PO date are required" });
  }

  const creditNoteNumber = await generateCreditNoteNumber(new Date(data.creditNoteDate));
  const note = await createCreditNote({
    creditNoteNumber,
    invoiceId: data.invoiceId,
    poNumber,
    poDate,
    creditNoteDate: data.creditNoteDate,
    reason: data.reason ?? "",
    baseAmount: data.baseAmount,
    gstType: data.gstType,
    gstRate: data.gstRate,
  });

  await logAudit({
    entityType: "CreditNote",
    entityId: note.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: note,
  });

  return res.status(201).json(withRemaining(withTotals(note)));
}

export async function updateCreditNote(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;
  if (data.items) {
    return res.status(400).json({ message: "Credit notes are amount-based. Items are not supported." });
  }
  const result = await updateCreditNoteWithGuard(id, data);
  if (result === "NOT_FOUND") return res.status(404).json({ message: "Credit note not found" });
  if (result === "IMMUTABLE") return res.status(400).json({ message: "This record is immutable and cannot be modified" });

  await logAudit({
    entityType: "CreditNote",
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

export async function issueCreditNote(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const updated = await documentIrnService.submitDocumentForIrn("CREDIT_NOTE", id, req.user?.id);

    await logAudit({
      entityType: "CreditNote",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: updated,
    });

    return res.json(updated);
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to issue credit note",
      details: err.details
    });
  }
}

export async function cancelCreditNoteIrn(req: Request, res: Response) {
  const { id } = req.params;
  const { reasonCode, remark } = req.body;

  if (!reasonCode || !remark) {
    return res.status(400).json({ message: "reasonCode and remark are required" });
  }

  try {
    const updated = await documentIrnService.cancelDocumentIrn("CREDIT_NOTE", id, reasonCode, remark, req.user?.id);

    await logAudit({
      entityType: "CreditNote",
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

export async function downloadCreditNotePdf(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.creditNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Credit note not found" });
  // if (note.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This document has been cancelled and is legally immutable." });
  // }
  const pdfBuffer = await generateCreditNotePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=${note.creditNoteNumber}.pdf`);
  return res.send(pdfBuffer);
}

export async function downloadCreditNoteExcel(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.creditNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Credit note not found" });

  const { getCreditNoteDto } = require("../services/pdfService");
  const { generateDocumentExcel } = require("../services/excelService");

  const dto = await getCreditNoteDto(id);
  const excelBuffer = await generateDocumentExcel(dto);

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename=${note.creditNoteNumber}.xlsx`);
  return res.send(excelBuffer);
}

export async function deleteCreditNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.creditNote.findUnique({ where: { id }, include: { irnRecord: true } });
  if (!note) return res.status(404).json({ message: "Credit note not found" });
  if (note.status !== "DRAFT" || note.irnRecord) {
    return res.status(400).json({ message: "Only draft documents can be deleted" });
  }
  await prisma.creditNote.delete({ where: { id } });
  return res.json({ message: "Credit note deleted" });
}
