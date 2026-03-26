import { prisma } from "../config/prisma";
import type { Prisma } from "@prisma/client";
import { filterTravelItems, hasTravelService } from "../utils/travelService";

export function calculatePoTotal(items: Array<{ total?: any }>) {
  return items.reduce((sum, item) => sum + Number(item.total || 0), 0);
}

export async function ensureTravelRecordsForPo(params: {
  poId: string;
  employeeIds: string[];
  totalAllowedAmount: number;
}) {
  const { poId, employeeIds, totalAllowedAmount } = params;

  for (const employeeId of employeeIds) {
    await prisma.travelRecord.upsert({
      where: { poId_employeeId: { poId, employeeId } },
      create: {
        poId,
        employeeId,
        totalAllowedAmount,
        status: "ACTIVE",
      },
      update: {
        totalAllowedAmount,
      },
    });
  }
}

export async function createTravelRecordsFromPO(
  poId: string,
  tx: Prisma.TransactionClient = prisma
) {
  const existingCount = await tx.travelRecord.count({ where: { poId } });
  if (existingCount > 0) return;

  const po = await tx.purchaseOrder.findUnique({
    where: { id: poId },
    include: { employees: true, items: { include: { service: true } } },
  });
  if (!po) {
    throw new Error("PO not found");
  }
  if (!hasTravelService(po)) return;
  if (po.projectStatus === "CANCELLED") {
    throw new Error("Project is cancelled. Action blocked.");
  }
  const travelItems = filterTravelItems(po.items || [], po.serviceType);
  if (!po.employees || po.employees.length === 0 || travelItems.length === 0) {
    throw new Error("Cannot activate Travel PO without travel details");
  }

  const employeeIds = po.employees.map((pe) => pe.employeeId);
  const totalAllowedAmount = calculatePoTotal(travelItems as Array<{ total: any }>);
  await ensureTravelRecordsForPo({ poId, employeeIds, totalAllowedAmount });
}

export async function applyAdvancePayment(params: { poId: string; employeeId: string; amount: number }) {
  const { poId, employeeId, amount } = params;
  await prisma.travelRecord.update({
    where: { poId_employeeId: { poId, employeeId } },
    data: { advancePaid: { increment: amount } },
  });
}

export async function applyTravelBill(params: { poId: string; employeeId: string; amount: number }) {
  const { poId, employeeId, amount } = params;
  await prisma.travelRecord.update({
    where: { poId_employeeId: { poId, employeeId } },
    data: { totalBillsSubmitted: { increment: amount } },
  });
}

export async function applyTravelInvoice(params: { poId: string; employeeId: string; amount: number }) {
  const { poId, employeeId, amount } = params;
  await prisma.travelRecord.update({
    where: { poId_employeeId: { poId, employeeId } },
    data: { totalInvoiced: { increment: amount } },
  });
}

export async function syncAdvanceUsage(params: { poId: string; employeeId: string }) {
  const { poId, employeeId } = params;
  const aggregate = await prisma.travelAdvance.aggregate({
    where: { poId, employeeId },
    _sum: { amount: true },
  });
  const totalAdvance = Number(aggregate._sum.amount || 0);

  await prisma.travelRecord.updateMany({
    where: { poId, employeeId },
    data: { advancePaid: totalAdvance },
  });
}
export async function syncTravelRecord(params: { poId: string; employeeId: string }) {
  const { poId, employeeId } = params;
  
  const aggregate = await prisma.travelInvoice.aggregate({
    where: { poId, employeeId, internalStatus: { not: "CANCELLED" } },
    _sum: { total: true, billsSubmitted: true },
  });

  await prisma.travelRecord.update({
    where: { poId_employeeId: { poId, employeeId } },
    data: {
      totalInvoiced: Number(aggregate._sum.total || 0),
      totalBillsSubmitted: Number(aggregate._sum.billsSubmitted || 0),
    },
  });
}
