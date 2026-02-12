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
    select: { id: true, accountId: true, poNumber: true, poDate: true },
  });

  const poInfoMap = new Map<string, { accountId: string; poNumber: string; poDate: Date }>();
  allPos.forEach((p) => {
    poInfoMap.set(p.id, { accountId: p.accountId, poNumber: p.poNumber, poDate: p.poDate });
  });

  const getLogicalKey = (poId: string, employeeId: string) => {
    const info = poInfoMap.get(poId);
    if (!info) return `${poId}:${employeeId}`;
    return `${info.accountId}:${info.poNumber}:${employeeId}`;
  };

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
    const key = getLogicalKey(inv.poId, inv.employeeId);
    const current = invoiceMap.get(key) || { amendmentNeeded: 0, billsPendingSubmission: 0, billsNotYetInvoiced: 0 };
    invoiceMap.set(key, {
      amendmentNeeded: current.amendmentNeeded + Number(inv.amendmentNeeded || 0),
      billsPendingSubmission: current.billsPendingSubmission + Number(inv.billsPendingSubmission || 0),
      billsNotYetInvoiced: current.billsNotYetInvoiced + Number(inv.billsNotYetInvoiced || 0),
    });
  }

  const advanceMap = new Map<string, number>();
  for (const adv of advances) {
    const key = getLogicalKey(adv.poId, adv.employeeId);
    advanceMap.set(key, (advanceMap.get(key) || 0) + Number(adv.amount || 0));
  }

  const consolidatedMap = new Map<string, any>();
  for (const rec of records) {
    const key = getLogicalKey(rec.poId, rec.employeeId);
    const info = poInfoMap.get(rec.poId);

    const current = consolidatedMap.get(key) || {
      poId: rec.poId, // Representative ID
      poNumber: info?.poNumber || rec.purchaseOrder?.poNumber,
      poDate: info?.poDate?.toISOString().slice(0, 10) || null,
      employeeId: rec.employeeId,
      employeeName: rec.employee?.name,
      totalAllowed: 0,
      advancePaid: 0,
      billsSubmitted: 0,
      invoicesRaised: 0,
    };

    consolidatedMap.set(key, {
      ...current,
      // For budget, we take the maximum found in the group (latest amendment)
      totalAllowed: Math.max(current.totalAllowed, Number(rec.totalAllowedAmount || 0)),
      advancePaid: current.advancePaid + Number(rec.advancePaid || 0),
      billsSubmitted: current.billsSubmitted + Number(rec.totalBillsSubmitted || 0),
      invoicesRaised: current.invoicesRaised + Number(rec.totalInvoiced || 0),
    });
  }

  const rows = Array.from(consolidatedMap.values()).map((row) => {
    const key = getLogicalKey(row.poId, row.employeeId);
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
