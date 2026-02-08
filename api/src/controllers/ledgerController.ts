import { Request, Response } from "express";
import { prisma } from "../config/prisma";

/**
 * API CONTRACT (FINANCE): Fields are stable. Do not remove or rename response fields.
 * Changes require accounting approval and versioned review.
 */
export async function getPoLedger(req: Request, res: Response) {
  const { poId } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: poId },
    include: { items: true, account: true },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });

  const invoices = await prisma.invoice.findMany({
    where: { poId, irnStatus: { not: "CANCELLED" } },
    include: { creditNotes: true, debitNotes: true },
    orderBy: { invoiceDate: "asc" },
  });

  const creditNotes = invoices.flatMap((inv) =>
    inv.creditNotes.filter((cn) => cn.status === "ISSUED" || cn.status === "ADJUSTED")
  );
  const debitNotes = invoices.flatMap((inv) =>
    inv.debitNotes.filter((dn) => dn.status === "ISSUED")
  );

  const poAmount = po.items.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const invoicedAmount = invoices.reduce((sum, inv) => sum + Number(inv.total || 0), 0);
  const creditNoteAmount = creditNotes.reduce((sum, cn) => {
    const appliedTaxable = Number(cn.adjustedTaxableAmount || 0);
    const appliedCgst = Number(cn.adjustedCgst || 0);
    const appliedSgst = Number(cn.adjustedSgst || 0);
    return sum + appliedTaxable + appliedCgst + appliedSgst;
  }, 0);
  const debitNoteAmount = debitNotes.reduce((sum, dn) => {
    const total = Number(dn.taxableAmount || 0) + Number(dn.cgst || 0) + Number(dn.sgst || 0) + Number(dn.igst || 0);
    return sum + total;
  }, 0);
  const netOutstanding = Math.max(0, poAmount - invoicedAmount + creditNoteAmount + debitNoteAmount);

  return res.json({
    poId: po.id,
    poNumber: po.poNumber,
    accountName: po.account.companyName,
    poAmount: Number(poAmount.toFixed(2)),
    invoicedAmount: Number(invoicedAmount.toFixed(2)),
    creditNoteAmount: Number(creditNoteAmount.toFixed(2)),
    debitNoteAmount: Number(debitNoteAmount.toFixed(2)),
    netOutstanding: Number(netOutstanding.toFixed(2)),
    invoices: invoices.map((inv) => ({
      id: inv.id,
      invoiceNumber: inv.invoiceNumber,
      invoiceDate: inv.invoiceDate.toISOString().slice(0, 10),
      total: Number(inv.total || 0),
      status: inv.status,
    })),
    creditNotes: creditNotes.map((cn) => ({
      id: cn.id,
      creditNoteNumber: cn.creditNoteNumber,
      creditNoteDate: cn.creditNoteDate.toISOString().slice(0, 10),
      total: Number(
        Number(cn.adjustedTaxableAmount || 0) + Number(cn.adjustedCgst || 0) + Number(cn.adjustedSgst || 0)
      ),
      status: cn.status,
    })),
    debitNotes: debitNotes.map((dn) => ({
      id: dn.id,
      debitNoteNumber: dn.debitNoteNumber,
      debitNoteDate: dn.createdAt.toISOString().slice(0, 10),
      total: Number(
        Number(dn.taxableAmount || 0) + Number(dn.cgst || 0) + Number(dn.sgst || 0) + Number(dn.igst || 0)
      ),
      status: dn.status,
    })),
  });
}
