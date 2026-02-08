import { Request, Response } from "express";
import { prisma } from "../config/prisma";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
export async function gstSummary(req: Request, res: Response) {
  const { month, year } = req.query as any;
  const m = Number(month);
  const y = Number(year);
  if (!m || !y || m < 1 || m > 12) {
    return res.status(400).json({ message: "month and year are required" });
  }

  const start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(y, m, 1, 0, 0, 0));

  const invoices = await prisma.invoice.findMany({
    where: {
      invoiceDate: { gte: start, lt: end },
      irnStatus: { not: "CANCELLED" },
    },
    select: { subtotal: true, cgst: true, sgst: true, igst: true, total: true },
  });

  const creditNoteAdjustments = await prisma.auditLog.findMany({
    where: {
      entityType: "CreditNote",
      action: "UPDATE",
      timestamp: { gte: start, lt: end },
    },
    select: { after: true },
  });

  const adjustmentIds = Array.from(
    new Set(
      creditNoteAdjustments
        .map((entry) => (entry.after as any)?.id)
        .filter((id) => typeof id === "string")
    )
  );
  const activeCreditNotes = adjustmentIds.length > 0
    ? await prisma.creditNote.findMany({
        where: { id: { in: adjustmentIds }, status: { not: "CANCELLED" } },
        select: { id: true },
      })
    : [];
  const activeCreditNoteIds = new Set(activeCreditNotes.map((cn) => cn.id));

  const debitNotes = await prisma.debitNote.findMany({
    where: {
      status: "ISSUED",
      immutableAt: { gte: start, lt: end },
    },
    select: { taxableAmount: true, cgst: true, sgst: true, igst: true, createdAt: true },
  });

  const invoiceTotals = invoices.reduce(
    (acc, inv) => {
      acc.taxable += Number(inv.subtotal || 0);
      acc.cgst += Number(inv.cgst || 0);
      acc.sgst += Number(inv.sgst || 0);
      acc.igst += Number(inv.igst || 0);
      acc.total += Number(inv.total || 0);
      return acc;
    },
    { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
  );

  const creditTotals = creditNoteAdjustments.reduce(
    (acc, entry) => {
      const after = entry.after as any;
      if (!after || !after.appliedInvoiceId) return acc;
      if (after.id && !activeCreditNoteIds.has(after.id)) return acc;
      acc.taxable += Number(after.appliedTaxable || 0);
      acc.cgst += Number(after.appliedCgst || 0);
      acc.sgst += Number(after.appliedSgst || 0);
      acc.total += Number(after.appliedTaxable || 0) + Number(after.appliedCgst || 0) + Number(after.appliedSgst || 0);
      return acc;
    },
    { taxable: 0, cgst: 0, sgst: 0, total: 0 }
  );

  const debitTotals = debitNotes.reduce(
    (acc, dn) => {
      acc.taxable += Number(dn.taxableAmount || 0);
      acc.cgst += Number(dn.cgst || 0);
      acc.sgst += Number(dn.sgst || 0);
      acc.igst += Number(dn.igst || 0);
      acc.total += Number(dn.taxableAmount || 0) + Number(dn.cgst || 0) + Number(dn.sgst || 0) + Number(dn.igst || 0);
      return acc;
    },
    { taxable: 0, cgst: 0, sgst: 0, igst: 0, total: 0 }
  );

  return res.json({
    month: m,
    year: y,
    invoices: {
      taxable: Number(invoiceTotals.taxable.toFixed(2)),
      cgst: Number(invoiceTotals.cgst.toFixed(2)),
      sgst: Number(invoiceTotals.sgst.toFixed(2)),
      igst: Number(invoiceTotals.igst.toFixed(2)),
      total: Number(invoiceTotals.total.toFixed(2)),
    },
    creditNotes: {
      taxable: Number(creditTotals.taxable.toFixed(2)),
      cgst: Number(creditTotals.cgst.toFixed(2)),
      sgst: Number(creditTotals.sgst.toFixed(2)),
      total: Number(creditTotals.total.toFixed(2)),
    },
    debitNotes: {
      taxable: Number(debitTotals.taxable.toFixed(2)),
      cgst: Number(debitTotals.cgst.toFixed(2)),
      sgst: Number(debitTotals.sgst.toFixed(2)),
      igst: Number(debitTotals.igst.toFixed(2)),
      total: Number(debitTotals.total.toFixed(2)),
    },
    net: {
      taxable: Number((invoiceTotals.taxable - creditTotals.taxable + debitTotals.taxable).toFixed(2)),
      cgst: Number((invoiceTotals.cgst - creditTotals.cgst + debitTotals.cgst).toFixed(2)),
      sgst: Number((invoiceTotals.sgst - creditTotals.sgst + debitTotals.sgst).toFixed(2)),
      igst: Number((invoiceTotals.igst + debitTotals.igst).toFixed(2)),
      total: Number((invoiceTotals.total - creditTotals.total + debitTotals.total).toFixed(2)),
    },
  });
}
