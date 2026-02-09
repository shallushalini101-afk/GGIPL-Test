import { prisma } from "../config/prisma";

function rangesOverlap(startA: Date, endA: Date, startB: Date, endB: Date) {
  return startA <= endB && endA >= startB;
}

export async function ensureNoOverlappingTravelPo(params: {
  vendorId: string;
  validFrom: Date;
  validTo: Date;
  excludePoId?: string;
}) {
  const existing = await prisma.purchaseOrder.findMany({
    where: {
      accountId: params.vendorId,
      serviceType: "TRAVEL",
      status: { in: ["APPROVED", "AMENDED_ACTIVE"] },
      id: params.excludePoId ? { not: params.excludePoId } : undefined,
    },
    select: { validFrom: true, validTo: true },
  });
  const overlap = existing.find((po) => rangesOverlap(po.validFrom, po.validTo, params.validFrom, params.validTo));
  if (overlap) {
    throw new Error("Another active Travel PO already exists for this period");
  }
}

export async function createTravelPOAmendment(params: {
  originalPoId: string;
  amendmentStartDate: string;
  newApprovedAmount: number;
  reason?: string;
}) {
  const amendmentStartDate = new Date(params.amendmentStartDate);
  if (Number.isNaN(amendmentStartDate.getTime())) {
    throw new Error("Invalid amendment start date");
  }

  return prisma.$transaction(async (tx) => {
    const original = await tx.purchaseOrder.findUnique({
      where: { id: params.originalPoId },
    });
    if (!original) throw new Error("Original PO not found");
    if (original.serviceType !== "TRAVEL") throw new Error("Only travel POs can be amended");
    if (!["APPROVED", "PARTIALLY_INVOICED"].includes(original.status)) {
      throw new Error("Original PO must be approved or partially invoiced to amend");
    }
    if (amendmentStartDate <= original.validFrom) {
      throw new Error("Amendment start date must be after original validFrom");
    }

    await tx.purchaseOrder.update({
      where: { id: original.id },
      data: {
        status: "SUPERSEDED",
        cancellationEffectiveAt: amendmentStartDate,
        cancellationReason: params.reason ?? null,
      },
    });

    const amended = await tx.purchaseOrder.create({
      data: {
        poNumber: `${original.poNumber}-A`,
        accountId: original.accountId,
        poDate: original.poDate,
        validFrom: amendmentStartDate,
        validTo: original.validTo,
        totalAmount: params.newApprovedAmount,
        status: "AMENDED_ACTIVE",
        serviceType: original.serviceType,
        billingType: original.billingType,
        reimbursementLimit: original.reimbursementLimit,
        isActive: original.isActive,
        parentPoId: original.id,
      },
    });

    await tx.purchaseOrder.update({
      where: { id: original.id },
      data: { supersededByPoId: amended.id },
    });

    return amended;
  });
}

export async function approvePurchaseOrder(poId: string) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: poId } });
  if (!po) {
    const err: any = new Error("PO not found");
    err.status = 404;
    throw err;
  }
  if (po.status !== "DRAFT") {
    const err: any = new Error("Only DRAFT POs can be approved");
    err.status = 400;
    throw err;
  }
  return prisma.purchaseOrder.update({
    where: { id: poId },
    data: {
      status: "APPROVED",
      approvedAt: new Date(),
    },
    include: { items: { include: { service: true } }, account: true, employees: { include: { employee: true } } },
  });
}
