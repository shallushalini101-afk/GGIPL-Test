import { prisma } from "../config/prisma";
import { createTravelRecordsFromPO } from "./travelRecordService";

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
      status: { in: ["ORIGINAL", "AMENDED_ACTIVE"] },
      supersededByPoId: null,
      projectStatus: { not: "CANCELLED" },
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
    const source = await tx.purchaseOrder.findUnique({
      where: { id: params.originalPoId },
    });
    if (!source) throw new Error("PO not found");
    if (!source.isActive) {
      throw new Error("PO is inactive");
    }
    if (source.supersededByPoId) {
      throw new Error("PO is already superseded");
    }
    if (source.projectStatus === "CANCELLED") {
      throw new Error("Project is cancelled. Action blocked.");
    }
    if (!["ORIGINAL", "AMENDED_ACTIVE"].includes(source.status)) {
      throw new Error("PO must be original or amended active to amend");
    }
    if (amendmentStartDate <= source.validFrom) {
      throw new Error("Amendment start date must be after current validFrom");
    }

    await tx.purchaseOrder.update({
      where: { id: source.id },
      data: {
        cancellationEffectiveAt: amendmentStartDate,
        cancellationReason: params.reason ?? null,
      },
    });

    const sourceItems = await tx.pOItem.findMany({ where: { poId: source.id } });
    const sourceEmployees = await tx.purchaseOrderEmployee.findMany({ where: { poId: source.id } });

    const amended = await tx.purchaseOrder.create({
      data: {
        poNumber: source.poNumber,
        projectName: source.projectName,
        poTitles: source.poTitles,
        projectStatus: source.projectStatus,
        accountId: source.accountId,
        poDate: source.poDate,
        validFrom: amendmentStartDate,
        validTo: source.validTo,
        totalAmount: params.newApprovedAmount,
        status: "AMENDED_ACTIVE",
        serviceType: source.serviceType,
        billingType: source.billingType,
        reimbursementLimit: source.reimbursementLimit,
        isActive: source.isActive,
        parentPoId: source.id,
        items: {
          create: sourceItems.map((i) => ({
            serviceId: i.serviceId,
            description: i.description,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            total: i.total,
            hsnSac: i.hsnSac,
            gstRate: i.gstRate,
          })),
        },
        employees: {
          create: sourceEmployees.map((e) => ({ employeeId: e.employeeId })),
        },
      },
    });

    await tx.purchaseOrder.update({
      where: { id: source.id },
      data: { supersededByPoId: amended.id },
    });

    return amended;
  });
}

export async function approvePurchaseOrder(poId: string) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({ where: { id: poId } });
    if (!po) {
      const err: any = new Error("PO not found");
      err.status = 404;
      throw err;
    }
    const err: any = new Error("Approval is no longer required");
    err.status = 400;
    throw err;

    const updated = await tx.purchaseOrder.update({
      where: { id: poId },
      data: {
        status: po.status,
      },
      include: { items: { include: { service: true } }, account: true, employees: { include: { employee: true } } },
    });

    if (updated.serviceType === "TRAVEL") {
      await createTravelRecordsFromPO(updated.id, tx);
    }

    return updated;
  });
}
