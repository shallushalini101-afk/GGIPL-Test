import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function getEmployeeDashboard(_req: Request, res: Response) {
  try {
    const [allPos, records, advances, invoices] = await Promise.all([
      prisma.purchaseOrder.findMany({
        select: { id: true, poNumber: true, parentPoId: true, remarks: true }
      }),
      prisma.travelRecord.findMany({
        include: { employee: { select: { name: true, bankName: true } } }
      }),
      prisma.travelAdvance.findMany({
        include: { employee: { select: { name: true, bankName: true } } }
      }),
      prisma.travelInvoice.findMany({
        where: { internalStatus: { not: "CANCELLED" } },
        include: { employee: { select: { name: true, bankName: true } } }
      }),
    ]);

    const poMap = new Map<string, typeof allPos[0]>();
    allPos.forEach(p => poMap.set(p.id, p));

    const rootPoCache = new Map<string, string>();
    const getRootId = (id: string): string => {
      if (rootPoCache.has(id)) return rootPoCache.get(id)!;
      const po = poMap.get(id);
      if (!po?.parentPoId) {
        rootPoCache.set(id, id);
        return id;
      }
      const rootId = getRootId(po.parentPoId);
      rootPoCache.set(id, rootId);
      return rootId;
    };

    const pairings = new Map<string, {
      poId: string;
      employeeId: string;
      employeeName: string;
      bankName: string;
      poNumber: string;
      remarks: string;
      totalAllowed: number;
      advancePaid: number;
      invoiceNumbers: Set<string>;
      invoicedAmount: number;
    }>();

    const ensureEntry = (poId: string, employeeId: string, employeeName: string, bankName: string) => {
      const rootId = getRootId(poId);
      const rootPo = poMap.get(rootId);
      const key = `${rootId}_${employeeId}`;
      if (!pairings.has(key)) {
        pairings.set(key, {
          poId: rootId,
          employeeId,
          employeeName,
          bankName,
          poNumber: rootPo?.poNumber || "-",
          remarks: rootPo?.remarks || "-",
          totalAllowed: 0,
          advancePaid: 0,
          invoiceNumbers: new Set(),
          invoicedAmount: 0
        });
      }
      return pairings.get(key)!;
    };

    records.forEach(r => {
      const entry = ensureEntry(r.poId, r.employeeId, r.employee?.name || "-", r.employee?.bankName || "-");
      entry.totalAllowed += Number(r.totalAllowedAmount || 0);
      // Legacy/Initial data often has totalInvoiced on the record itself
      entry.invoicedAmount += Number(r.totalInvoiced || 0);
    });

    advances.forEach(a => {
      const entry = ensureEntry(a.poId, a.employeeId, a.employee?.name || "-", a.employee?.bankName || "-");
      entry.advancePaid += Number(a.amount || 0);
    });

    invoices.forEach(i => {
      const entry = ensureEntry(i.poId, i.employeeId, i.employee?.name || "-", i.employee?.bankName || "-");
      const amt = Number(i.invoicesRaised || i.total || 0);
      entry.invoicedAmount += amt;
      if (i.trNumber) entry.invoiceNumbers.add(i.trNumber);
    });

    const rows = Array.from(pairings.values()).map((p) => {
      const balance = p.totalAllowed - (p.advancePaid + p.invoicedAmount);
      const invoiceNumbers = Array.from(p.invoiceNumbers);
      
      // If we have an amount but no numbers, add a placeholder to reflect the value in the UI
      if (invoiceNumbers.length === 0 && p.invoicedAmount > 0) {
        invoiceNumbers.push(`Invoiced: ${p.invoicedAmount.toLocaleString('en-IN')}`);
      }

      return {
        id: `${p.poId}_${p.employeeId}`,
        poId: p.poId,
        employeeName: p.employeeName,
        bankName: p.bankName,
        poNumber: p.poNumber,
        advancePaid: p.advancePaid,
        invoiceNumbers: invoiceNumbers,
        poBalance: balance,
        remarks: p.remarks,
      };
    }).sort((a, b) => a.employeeName.localeCompare(b.employeeName));

    return res.json(rows);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("[EmployeeDashboard] Error:", message);
    return res.status(500).json({ message: "Failed to load consolidated employee dashboard." });
  }
}

