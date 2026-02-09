import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, DebitNoteStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { generateDebitNoteNumber } from "../utils/numbering";
import { MockIrnService } from "../services/irnService";
import { buildDebitNoteIrnPayload } from "../services/irnPayloadBuilder";
import { createDebitNote, issueDebitNoteWithIrn, updateDebitNoteWithGuard } from "../services/debitNoteService";
import { generateDebitNotePdf } from "../services/pdfService";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
// TODO: Gate MockIrnService behind an environment flag (e.g., IRN_MODE=MOCK) for production safety.
const irnService = new MockIrnService();

function withTotals(note: any) {
  const total = Number(note.taxableAmount || 0) + Number(note.cgst || 0) + Number(note.sgst || 0) + Number(note.igst || 0);
  return { ...note, total: Number(total.toFixed(2)) };
}

export async function listDebitNotes(req: Request, res: Response) {
  const { status, referenceInvoiceId } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as DebitNoteStatus;
  if (referenceInvoiceId) filters.referenceInvoiceId = referenceInvoiceId;

  const notes = await prisma.debitNote.findMany({
    where: filters,
    include: { referenceInvoice: { include: { irnRecord: true } } },
    orderBy: { createdAt: "desc" },
  });
  return res.json(notes.map(withTotals));
}

export async function getDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({
    where: { id },
    include: { referenceInvoice: { include: { irnRecord: true } } },
  });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  if (note.status === "CANCELLED") {
    return res.status(400).json({ message: "This debit note is cancelled and cannot be modified or viewed" });
  }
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
  const before = await prisma.debitNote.findUnique({ where: { id } });
  if (!before) return res.status(404).json({ message: "Debit note not found" });
  if (before.status !== "DRAFT") return res.json(withTotals(before));

  const updated = await issueDebitNoteWithIrn(id, async ({ debitNote, referenceInvoiceIrn }) => {
    const payload = buildDebitNoteIrnPayload({ debitNote, referenceInvoiceIrn });
    return await irnService.createDocumentIRN({
      documentType: "DBN",
      documentNumber: debitNote.debitNoteNumber,
      payload,
    });
  });

  await logAudit({
    entityType: "DebitNote",
    entityId: updated.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before,
    after: updated,
  });

  return res.json(withTotals(updated));
}

export async function cancelDebitNote(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  if (note.status === "CANCELLED") return res.status(400).json({ message: "IRN already cancelled" });
  if (note.status !== "ISSUED" || !note.irn) {
    return res.status(400).json({ message: "Debit note must be issued before IRN cancellation" });
  }

  await irnService.cancelDocumentIRN({ documentType: "DBN", irn: note.irn, reason: "IRN_CANCELLED" });

  const updated = await prisma.debitNote.update({
    where: { id },
    data: { status: "CANCELLED", immutableAt: new Date(), immutableReason: "IRN_CANCELLED" },
  });

  await logAudit({
    entityType: "DebitNote",
    entityId: updated.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: note,
    after: updated,
  });

  return res.json(withTotals(updated));
}

export async function downloadDebitNotePdf(req: Request, res: Response) {
  const { id } = req.params;
  const note = await prisma.debitNote.findUnique({ where: { id } });
  if (!note) return res.status(404).json({ message: "Debit note not found" });
  if (note.status === "CANCELLED") {
    return res.status(400).json({ message: "This debit note is cancelled and cannot be modified or viewed" });
  }
  const pdfBuffer = await generateDebitNotePdf(id);
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename=debit-note-${id}.pdf`);
  return res.send(pdfBuffer);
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
