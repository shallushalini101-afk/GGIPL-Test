import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, DebitNoteStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { generateDebitNoteNumber } from "../utils/numbering";
import { createDebitNote, updateDebitNoteWithGuard } from "../services/debitNoteService"; // Removed issueDebitNoteWithIrn as service is now DocumentIrnService
import { generateDebitNotePdf } from "../services/pdfService";
import { documentIrnService } from "../services/documentIrnService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */

function withTotals(note: any) {
  const total = Number(note.taxableAmount || 0) + Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0);
  const remainingTaxable = Number(note.taxableAmount || 0) - Number(note.adjustedTaxableAmount || 0);
  const remainingCgst = Number(note.cgst || 0) - Number(note.adjustedCgst || 0);
  const remainingSgst = Number(note.sgst || 0) - Number(note.adjustedSgst || 0);
  const remainingIgst = Number(note.igst || 0) - Number(note.adjustedIgst || 0);
  return {
    ...note,
    total: Number(total.toFixed(2)),
    remainingTaxable: Number(remainingTaxable.toFixed(2)),
    remainingCgst: Number(remainingCgst.toFixed(2)),
    remainingSgst: Number(remainingSgst.toFixed(2)),
    remainingIgst: Number(remainingIgst.toFixed(2)),
    poId: note.referenceInvoice?.poId || null,
  };
}

export async function listDebitNotes(req: Request, res: Response) {
  const { status, referenceInvoiceId } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as DebitNoteStatus;
  if (referenceInvoiceId) filters.referenceInvoiceId = referenceInvoiceId;

  const notes = await prisma.debitNote.findMany({
    where: filters,
    include: {
      irnRecord: true,
      referenceInvoice: { include: { irnRecord: true, purchaseOrder: { include: { account: true } } } }
    },
    orderBy: { createdAt: "desc" },
  });
  return res.json(notes.map(withTotals));
}

export async function getDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({
    where: { id },
    include: {
      irnRecord: true,
      referenceInvoice: { include: { irnRecord: true, purchaseOrder: { include: { account: true } } } }
    }
  });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  // if (note.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This debit note is cancelled and cannot be modified or viewed" });
  // }
  return res.json(withTotals(note));
}

export async function createDebitNoteHandler(req: Request, res: Response) {
  const data = req.body as any;
  const invoice = await prisma.invoice.findUnique({ where: { id: data.referenceInvoiceId } });
  if (!invoice) return res.status(400).json({ message: "Invoice not found" });

  const debitNoteNumber = await generateDebitNoteNumber(new Date());
  const note = await createDebitNote({
    debitNoteNumber,
    referenceInvoiceId: data.referenceInvoiceId,
    taxableAmount: data.taxableAmount,
  });

  await logAudit({
    entityType: "DebitNote",
    entityId: note.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: note,
  });

  return res.status(201).json(withTotals(note));
}

export async function updateDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;
  const result = await updateDebitNoteWithGuard(id, data);
  if (result === "NOT_FOUND") return res.status(404).json({ message: "Debit note not found" });

  await logAudit({
    entityType: "DebitNote",
    entityId: id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: result.before,
    after: result.metadataOnly
      ? { ...result.updated, auditReason: "Metadata correction after submission" }
      : result.updated,
  });

  return res.json(withTotals(result.updated));
}

export async function issueDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const updated = await documentIrnService.submitDocumentForIrn("DEBIT_NOTE", id, req.user?.id);

    await logAudit({
      entityType: "DebitNote",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: updated,
    });

    return res.json(withTotals(updated));
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to issue debit note",
      details: err.details
    });
  }
}

export async function cancelDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const { reasonCode, remark } = req.body;

  if (!reasonCode || !remark) {
    return res.status(400).json({ message: "reasonCode and remark are required" });
  }

  try {
    const updated = await documentIrnService.cancelDocumentIrn("DEBIT_NOTE", id, reasonCode, remark, req.user?.id);

    await logAudit({
      entityType: "DebitNote",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: updated,
    });

    return res.json(withTotals(updated));
  } catch (err: any) {
    const status = err.status || 500;
    return res.status(status).json({
      message: err.message || "Failed to cancel IRN",
      details: err.details
    });
  }
}

export async function downloadDebitNotePdf(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  // if (note.status === "CANCELLED") {
  //   return res.status(400).json({ message: "This debit note is cancelled and cannot be modified or viewed" });
  // }
  const pdfBuffer = await generateDebitNotePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=${note.debitNoteNumber}.pdf`);
  return res.send(pdfBuffer);
}

export async function downloadDebitNoteExcel(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Debit note not found" });

  const { getDebitNoteDto } = require("../services/pdfService");
  const { generateDocumentExcel } = require("../services/excelService");

  const dto = await getDebitNoteDto(id);
  const excelBuffer = await generateDocumentExcel(dto);

  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename=${note.debitNoteNumber}.xlsx`);
  return res.send(excelBuffer);
}

export async function deleteDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  if (note.status === "CANCELLED") {
    return res.status(400).json({ message: "This debit note is cancelled and cannot be modified or viewed" });
  }
  if (note.status !== "DRAFT") {
    return res.status(400).json({ message: "Only draft documents can be deleted" });
  }
  await prisma.debitNote.delete({ where: { id } });
  return res.json({ message: "Debit note deleted" });
}
