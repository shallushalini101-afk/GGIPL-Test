import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  // 1. Fetch all data sources
  const [records, invoices, advances, allPos] = await Promise.all([
    prisma.travelRecord.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelInvoice.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.travelAdvance.findMany({ include: { employee: true, purchaseOrder: true } }),
    prisma.purchaseOrder.findMany({ select: { id: true, accountId: true, poNumber: true, poDate: true } }),
  ]);

  const poInfoMap = new Map<string, { accountId: string; poNumber: string; poDate: Date }>();
  allPos.forEach((p) => {
    poInfoMap.set(p.id, { accountId: p.accountId, poNumber: p.poNumber, poDate: p.poDate });
  });

  const normalizePo = (num: string) => (num || "").trim().toUpperCase();

  const getLogicalKey = (poId: string, employeeId: string) => {
    const info = poInfoMap.get(poId);
    if (!info) return `${poId}:${employeeId}`;
    return `${info.accountId}:${normalizePo(info.poNumber)}:${employeeId}`;
  };

  const consolidatedMap = new Map<string, any>();

  const ensureEntry = (poId: string, employeeId: string, poNumber: string, poDate: Date | null, employeeName: string) => {
    const key = getLogicalKey(poId, employeeId);
    if (!consolidatedMap.has(key)) {
      consolidatedMap.set(key, {
        poId,
        poNumber: normalizePo(poNumber),
        poDate: poDate?.toISOString().slice(0, 10) || null,
        employeeId,
        employeeName,
        totalAllowed: 0,
        advancePaid: 0,
        billsSubmitted: 0,
        invoicesRaised: 0,
        amendmentsNeeded: 0,
        billsPendingSubmission: 0,
        billsNotYetInvoiced: 0,
      });
    }
    return consolidatedMap.get(key);
  };

  // 2. Aggregate from TravelRecords (Budgets and base stats)
  for (const rec of records) {
    const entry = ensureEntry(rec.poId, rec.employeeId, rec.purchaseOrder.poNumber, rec.purchaseOrder.poDate, rec.employee.name);
    entry.totalAllowed = Math.max(entry.totalAllowed, Number(rec.totalAllowedAmount || 0));
    entry.advancePaid += Number(rec.advancePaid || 0);
    entry.billsSubmitted += Number(rec.totalBillsSubmitted || 0);
    entry.invoicesRaised += Number(rec.totalInvoiced || 0);
  }

  // 3. Aggregate from TravelInvoices (Actuals and status flags)
  for (const inv of invoices) {
    const entry = ensureEntry(inv.poId, inv.employeeId, inv.purchaseOrder.poNumber, inv.purchaseOrder.poDate, inv.employee.name);
    entry.amendmentsNeeded += Number(inv.amendmentNeeded || 0);
    entry.billsPendingSubmission += Number(inv.billsPendingSubmission || 0);
    entry.billsNotYetInvoiced += Number(inv.billsNotYetInvoiced || 0);
    // Note: billsSubmitted and invoicesRaised are usually tracked in TravelRecord, 
    // but if we want per-invoice totals, we'd need to sum them here if they aren't in Record.
    // However, the current model keeps these as calculated fields in records.
  }

  // 4. Aggregate from TravelAdvances
  for (const adv of advances) {
    ensureEntry(adv.poId, adv.employeeId, adv.purchaseOrder.poNumber, adv.purchaseOrder.poDate, adv.employee.name);
  }

  // Recalculate advancePaid specifically from the advances source to be most accurate
  const advancesSummary = new Map<string, number>();
  for (const adv of advances) {
    const key = getLogicalKey(adv.poId, adv.employeeId);
    advancesSummary.set(key, (advancesSummary.get(key) || 0) + Number(adv.amount || 0));
  }

  const rows = Array.from(consolidatedMap.values()).map((row) => {
    const key = getLogicalKey(row.poId, row.employeeId);
    const advancePaid = advancesSummary.get(key) ?? row.advancePaid;

    const totalAllowed = row.totalAllowed;
    const billsSubmitted = row.billsSubmitted;
    const invoicesRaised = row.invoicesRaised;

    const billsPending = Math.max(0, totalAllowed - billsSubmitted);
    const remainingBalance = Math.max(0, totalAllowed - advancePaid - invoicesRaised);

    return {
      ...row,
      advancePaid,
      billsPending,
      remainingBalance,
    };
  });

  return res.json(rows);
}
