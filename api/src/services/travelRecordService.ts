import { prisma } from "../config/prisma";

export function calculatePoTotal(items: Array<{ total: any }>) {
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
