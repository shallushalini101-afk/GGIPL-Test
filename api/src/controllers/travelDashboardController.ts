import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  // 1. Fetch all data sources
  const [records, invoices, advances, allPos] = await Promise.all([
    prisma.travelRecord.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelInvoice.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelAdvance.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.purchaseOrder.findMany({ select: { id: true, accountId: true, poNumber: true, poDate: true, parentPoId: true } }),
  ]);

  // Create lookup maps
  const poMap = new Map<string, any>();
  allPos.forEach((p) => poMap.set(p.id, p));

  const normalizePo = (num: string) => (num || "").trim().toUpperCase();

  // Recursive root PO resolution
  const rootPoIdCache = new Map<string, string>();
  const getRootPoId = (poId: string): string => {
    if (rootPoIdCache.has(poId)) return rootPoIdCache.get(poId)!;
    const po = poMap.get(poId);
    if (!po?.parentPoId) {
      rootPoIdCache.set(poId, poId);
      return poId;
    }
    const rootId = getRootPoId(po.parentPoId);
    rootPoIdCache.set(poId, rootId);
    return rootId;
  };

  const getLogicalKey = (poId: string, employeeId: string) => {
    const rootId = getRootPoId(poId);
    const rootPo = poMap.get(rootId);
    if (!rootPo) {
      // Fallback if PO info missing
      return `ERR:${poId}:${employeeId}`;
    }
    return `${rootId}:${employeeId}`;
  };

  const consolidatedMap = new Map<string, any>();

  const ensureEntry = (poId: string, employeeId: string, poNumber: string, poDate: Date | null, employeeName: string) => {
    const key = getLogicalKey(poId, employeeId);
    if (!consolidatedMap.has(key)) {
      const rootId = getRootPoId(poId);
      const rootPo = poMap.get(rootId) || { poNumber, poDate };
      consolidatedMap.set(key, {
        poId: rootId,
        poNumber: normalizePo(rootPo.poNumber),
        poDate: rootPo.poDate?.toISOString().slice(0, 10) || null,
        employeeId,
        employeeName,
        totalAllowed: 0,
        advancePaid: 0,
        billsSubmitted: 0,
        invoicesRaised: 0,
        amendmentsNeeded: 0,
        billsPendingSubmission: 0,
        billsPaid: 0,
        invoiceNumbers: new Set<string>(),
      });
    }
    return consolidatedMap.get(key);
  };

  // 2. Aggregate from TravelRecords (Budgets and base stats)
  for (const rec of records) {
    const entry = ensureEntry(rec.poId, rec.employeeId, rec.purchaseOrder.poNumber, rec.purchaseOrder.poDate, rec.employee.name);
    // Cumulative fields should use Math.max across amendments
    entry.totalAllowed = Math.max(entry.totalAllowed, Number(rec.totalAllowedAmount || 0));
    entry.advancePaid = Math.max(entry.advancePaid, Number(rec.advancePaid || 0));
    entry.invoicesRaised = Math.max(entry.invoicesRaised, Number(rec.totalInvoiced || 0));
  }

  // 3. Aggregate from TravelInvoices (actual values entered in invoice forms)
  for (const inv of invoices) {
    if (inv.status === "CANCELLED") continue;
    const entry = ensureEntry(inv.poId, inv.employeeId, inv.purchaseOrder.poNumber, inv.purchaseOrder.poDate, inv.employee.name);
    // Show bill amounts directly from travel invoices:
    // prefer explicit billsSubmitted, fallback to invoice total when bills section wasn't filled.
    const explicitBills = Number(inv.billsSubmitted || 0);
    const billAmount = explicitBills > 0 ? explicitBills : Number(inv.total || 0);
    if (inv.status === "PAID") {
      entry.billsPaid += billAmount;
    } else if (inv.status === "SUBMITTED") {
      entry.billsSubmitted += billAmount;
    }
    entry.amendmentsNeeded += Number(inv.amendmentNeeded || 0);
    entry.billsPendingSubmission += Number(inv.billsPendingSubmission || 0);
    if (inv.trNumber) entry.invoiceNumbers.add(inv.trNumber);
  }

  // 4. Aggregate from TravelAdvances (Sum actual transactions)
  const advancesSummary = new Map<string, number>();
  for (const adv of advances) {
    const key = getLogicalKey(adv.poId, adv.employeeId);
    advancesSummary.set(key, (advancesSummary.get(key) || 0) + Number(adv.amount || 0));
  }

  const rows = Array.from(consolidatedMap.values()).map((row) => {
    const key = getLogicalKey(row.poId, row.employeeId);

    // Explicit advances take precedence over record-level field if present
    const actualAdvanceTotal = advancesSummary.get(key) ?? row.advancePaid;

    const totalAllowed = row.totalAllowed;
    const billsSubmitted = row.billsSubmitted;
    const invoicesRaised = row.invoicesRaised;

    const billsPending = Math.max(0, totalAllowed - billsSubmitted);
    const remainingBalance = Math.max(0, totalAllowed - actualAdvanceTotal - invoicesRaised);

    return {
      ...row,
      advancePaid: actualAdvanceTotal,
      billsPending,
      remainingBalance,
      invoiceNumbers: Array.from(row.invoiceNumbers),
    };
  });

  return res.json(rows);
}
