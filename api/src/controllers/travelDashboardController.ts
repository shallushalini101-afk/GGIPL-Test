import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  const records = await prisma.travelRecord.findMany({
    include: {
      employee: true,
      purchaseOrder: true,
    },
  });

  const allPos = await prisma.purchaseOrder.findMany({
    select: { id: true, parentPoId: true, poNumber: true, poDate: true },
  });

  const parentMap = new Map<string, string | null>(allPos.map((p) => [p.id, p.parentPoId || null]));
  const rootCache = new Map<string, string>();
  const getRootId = (poId: string) => {
    if (rootCache.has(poId)) return rootCache.get(poId)!;
    let current = poId;
    let parent = parentMap.get(current) || null;
    while (parent) {
      current = parent;
      parent = parentMap.get(current) || null;
    }
    rootCache.set(poId, current);
    return current;
  };

  const poInfoMap = new Map<string, { poNumber: string; poDate: Date }>();
  allPos.forEach((p) => {
    const rootId = getRootId(p.id);
    if (!poInfoMap.has(rootId) || (p.parentPoId === null)) {
      poInfoMap.set(rootId, { poNumber: p.poNumber, poDate: p.poDate });
    }
  });

  const invoices = await prisma.travelInvoice.findMany({
    select: {
      poId: true,
      employeeId: true,
      amendmentNeeded: true,
      billsPendingSubmission: true,
      billsNotYetInvoiced: true,
    },
  });

  const advances = await prisma.travelAdvance.findMany({
    select: {
      poId: true,
      employeeId: true,
      amount: true,
    },
  });

  const invoiceMap = new Map<string, { amendmentNeeded: number; billsPendingSubmission: number; billsNotYetInvoiced: number }>();
  for (const inv of invoices) {
    const rootPoId = getRootId(inv.poId);
    const key = `${rootPoId}:${inv.employeeId}`;
    const current = invoiceMap.get(key) || { amendmentNeeded: 0, billsPendingSubmission: 0, billsNotYetInvoiced: 0 };
    invoiceMap.set(key, {
      amendmentNeeded: current.amendmentNeeded + Number(inv.amendmentNeeded || 0),
      billsPendingSubmission: current.billsPendingSubmission + Number(inv.billsPendingSubmission || 0),
      billsNotYetInvoiced: current.billsNotYetInvoiced + Number(inv.billsNotYetInvoiced || 0),
    });
  }

  const advanceMap = new Map<string, number>();
  for (const adv of advances) {
    const rootPoId = getRootId(adv.poId);
    const key = `${rootPoId}:${adv.employeeId}`;
    advanceMap.set(key, (advanceMap.get(key) || 0) + Number(adv.amount || 0));
  }

  const consolidatedMap = new Map<string, any>();
  for (const rec of records) {
    const rootId = getRootId(rec.poId);
    const key = `${rootId}:${rec.employeeId}`;
    const poInfo = poInfoMap.get(rootId);

    const current = consolidatedMap.get(key) || {
      poId: rootId,
      poNumber: poInfo?.poNumber || rec.purchaseOrder?.poNumber,
      poDate: poInfo?.poDate?.toISOString().slice(0, 10) || null,
      employeeId: rec.employeeId,
      employeeName: rec.employee?.name,
      totalAllowed: 0,
      advancePaid: 0,
      billsSubmitted: 0,
      invoicesRaised: 0,
    };

    consolidatedMap.set(key, {
      ...current,
      totalAllowed: current.totalAllowed + Number(rec.totalAllowedAmount || 0),
      advancePaid: current.advancePaid + Number(rec.advancePaid || 0),
      billsSubmitted: current.billsSubmitted + Number(rec.totalBillsSubmitted || 0),
      invoicesRaised: current.invoicesRaised + Number(rec.totalInvoiced || 0),
    });
  }

  const rows = Array.from(consolidatedMap.values()).map((row) => {
    const key = `${row.poId}:${row.employeeId}`;
    const totalAllowed = row.totalAllowed;
    const advancePaid = advanceMap.get(key) ?? row.advancePaid;
    const billsSubmitted = row.billsSubmitted;
    const invoicesRaised = row.invoicesRaised;
    const billsPending = Math.max(0, totalAllowed - billsSubmitted);
    const remainingBalance = Math.max(0, totalAllowed - advancePaid - invoicesRaised);
    const invoiceAgg = invoiceMap.get(key) || { amendmentNeeded: 0, billsPendingSubmission: 0, billsNotYetInvoiced: 0 };

    return {
      ...row,
      billsPending,
      billsPendingSubmission: invoiceAgg.billsPendingSubmission || billsPending,
      billsNotYetInvoiced: invoiceAgg.billsNotYetInvoiced,
      amendmentsNeeded: invoiceAgg.amendmentNeeded,
      remainingBalance,
    };
  });

  return res.json(rows);
}
