import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  const records = await prisma.travelRecord.findMany({
    include: {
      employee: true,
      purchaseOrder: true,
    },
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
    const key = `${inv.poId}:${inv.employeeId}`;
    const current = invoiceMap.get(key) || { amendmentNeeded: 0, billsPendingSubmission: 0, billsNotYetInvoiced: 0 };
    invoiceMap.set(key, {
      amendmentNeeded: current.amendmentNeeded + Number(inv.amendmentNeeded || 0),
      billsPendingSubmission: current.billsPendingSubmission + Number(inv.billsPendingSubmission || 0),
      billsNotYetInvoiced: current.billsNotYetInvoiced + Number(inv.billsNotYetInvoiced || 0),
    });
  }
  const advanceMap = new Map<string, number>();
  for (const adv of advances) {
    const key = `${adv.poId}:${adv.employeeId}`;
    advanceMap.set(key, (advanceMap.get(key) || 0) + Number(adv.amount || 0));
  }

  const rows = records.map((rec) => {
    const key = `${rec.poId}:${rec.employeeId}`;
    const totalAllowed = Number(rec.totalAllowedAmount || 0);
    const advancePaid = advanceMap.get(key) ?? Number(rec.advancePaid || 0);
    const billsSubmitted = Number(rec.totalBillsSubmitted || 0);
    const invoicesRaised = Number(rec.totalInvoiced || 0);
    const billsPending = Math.max(0, totalAllowed - billsSubmitted);
    const remainingBalance = Math.max(0, totalAllowed - advancePaid - invoicesRaised);
    const invoiceAgg = invoiceMap.get(key) || { amendmentNeeded: 0, billsPendingSubmission: 0, billsNotYetInvoiced: 0 };
    return {
      poId: rec.poId,
      poNumber: rec.purchaseOrder?.poNumber,
      poDate: rec.purchaseOrder?.poDate?.toISOString().slice(0, 10) || null,
      employeeId: rec.employeeId,
      employeeName: rec.employee?.name,
      totalAllowed,
      advancePaid,
      billsSubmitted,
      billsPending,
      billsPendingSubmission: invoiceAgg.billsPendingSubmission || billsPending,
      billsNotYetInvoiced: invoiceAgg.billsNotYetInvoiced,
      invoicesRaised,
      amendmentsNeeded: invoiceAgg.amendmentNeeded,
      remainingBalance,
    };
  });

  return res.json(rows);
}
