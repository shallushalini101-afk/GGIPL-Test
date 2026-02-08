import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function travelDashboard(_req: Request, res: Response) {
  const records = await prisma.travelRecord.findMany({
    include: {
      employee: true,
      purchaseOrder: true,
    },
  });

  const rows = records.map((rec) => {
    const totalAllowed = Number(rec.totalAllowedAmount || 0);
    const advancePaid = Number(rec.advancePaid || 0);
    const billsSubmitted = Number(rec.totalBillsSubmitted || 0);
    const invoicesRaised = Number(rec.totalInvoiced || 0);
    const billsPending = Math.max(0, totalAllowed - billsSubmitted);
    const remainingBalance = Math.max(0, totalAllowed - advancePaid - invoicesRaised);
    return {
      poId: rec.poId,
      poNumber: rec.purchaseOrder?.poNumber,
      employeeId: rec.employeeId,
      employeeName: rec.employee?.name,
      totalAllowed,
      advancePaid,
      billsSubmitted,
      billsPending,
      invoicesRaised,
      remainingBalance,
    };
  });

  return res.json(rows);
}
