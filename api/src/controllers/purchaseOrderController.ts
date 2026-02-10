import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, POStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { calculatePoTotal, createTravelRecordsFromPO } from "../services/travelRecordService";
import { hasTravelService } from "../utils/travelService";
import { mapPurchaseOrderItemsToInvoiceItems } from "../services/invoiceItemMapper";
import { approvePurchaseOrder, createTravelPOAmendment, ensureNoOverlappingTravelPo } from "../services/purchaseOrderService";

export async function listPurchaseOrders(req: Request, res: Response) {
  const { dateFrom, dateTo, status, employeeId, accountId } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as POStatus;
  if (accountId) filters.accountId = accountId;
  if (employeeId) {
    filters.employees = { some: { employeeId } };
  }
  if (dateFrom || dateTo) {
    filters.poDate = {};
    if (dateFrom) filters.poDate.gte = new Date(dateFrom);
    if (dateTo) filters.poDate.lte = new Date(dateTo);
  }

  const pos = await prisma.purchaseOrder.findMany({
    where: filters,
    include: {
      items: { include: { service: true } },
      account: true,
      employees: { include: { employee: true } },
      invoices: true,
      amendments: { select: { id: true } },
    },
    orderBy: { poDate: "desc" },
  });
  const poIds = pos.map((po) => po.id);
  const advances = await prisma.travelAdvance.findMany({
    where: { poId: { in: poIds } },
    select: { poId: true },
    distinct: ["poId"],
  });
  const advanceSet = new Set(advances.map((row) => row.poId));
  const enriched = pos.map((po) => {
    const poAmount = Number(po.totalAmount || 0);
    const invoicedAmount = po.invoices
      .filter((inv) => inv.irnStatus !== "CANCELLED")
      .reduce((sum, inv) => sum + Number(inv.subtotal || 0), 0);
    const balanceAmount = Math.max(0, poAmount - invoicedAmount);
    return {
      ...po,
      poAmount,
      invoicedAmount,
      balanceAmount,
      hasAmendments: (po.amendments || []).length > 0,
      isAmended: Boolean(po.parentPoId || po.supersededByPoId),
      hasTravelAdvance: advanceSet.has(po.id),
    };
  });
  return res.json(enriched);
}

export async function getPurchaseOrder(req: Request, res: Response) {
  const { id } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: {
      items: { include: { service: true } },
      account: true,
      employees: { include: { employee: true } },
      invoices: true,
      amendments: { select: { id: true } },
    },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });
  const advance = await prisma.travelAdvance.findFirst({
    where: { poId: po.id },
    select: { id: true },
  });
  const poAmount = Number(po.totalAmount || 0);
  const invoicedAmount = po.invoices
    .filter((inv) => inv.irnStatus !== "CANCELLED")
    .reduce((sum, inv) => sum + Number(inv.subtotal || 0), 0);
  const balanceAmount = Math.max(0, poAmount - invoicedAmount);
  return res.json({
    ...po,
    poAmount,
    invoicedAmount,
    balanceAmount,
    hasAmendments: (po.amendments || []).length > 0,
    isAmended: Boolean(po.parentPoId || po.supersededByPoId),
    hasTravelAdvance: Boolean(advance),
  });
}

export async function getPurchaseOrderItems(req: Request, res: Response) {
  const { id } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { items: { include: { service: true } } },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });
  const items = mapPurchaseOrderItemsToInvoiceItems(po.items);
  return res.json(items);
}

export async function createPurchaseOrder(req: Request, res: Response) {
  const data = req.body as any;
  const validFrom = new Date(data.validFrom);
  const validTo = new Date(data.validTo);
  if (Number.isNaN(validFrom.getTime()) || Number.isNaN(validTo.getTime())) {
    return res.status(400).json({ message: "Invalid service period dates" });
  }
  if (validTo < validFrom) {
    return res.status(400).json({ message: "End date cannot be before start date" });
  }
  if (data.billingType === "REIMBURSEMENT_LIMIT" && (!data.reimbursementLimit || Number(data.reimbursementLimit) <= 0)) {
    return res.status(400).json({ message: "Reimbursement limit must be greater than 0" });
  }
  const account = await prisma.account.findUnique({ where: { id: data.accountId } });
  if (!account || !account.isActive) {
    return res.status(400).json({ message: "Account not found or inactive" });
  }
  const employees = await prisma.employee.findMany({ where: { id: { in: data.employeeIds } } });
  if (employees.length !== data.employeeIds.length) {
    return res.status(400).json({ message: "Invalid employee selection" });
  }
  const services = await prisma.serviceType.findMany({ where: { id: { in: data.items.map((i: any) => i.serviceId) } } });
  const inactive = services.find((s) => !s.isActive);
  if (inactive) {
    return res.status(400).json({ message: "Inactive service cannot be used in PO" });
  }
  const targetStatus = (data.status ?? "ORIGINAL") as POStatus;
  if (data.serviceType === "TRAVEL" && ["ORIGINAL", "AMENDED_ACTIVE"].includes(targetStatus)) {
    try {
      await ensureNoOverlappingTravelPo({ vendorId: data.accountId, validFrom, validTo });
    } catch (err: any) {
      return res.status(409).json({ message: err.message || "Overlapping travel PO exists" });
    }
  }

  const poTotal = calculatePoTotal(data.items || []);
  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber: data.poNumber,
      projectName: data.projectName ?? null,
      poTitles: data.poTitles ?? [],
      projectStatus: data.projectStatus ?? "ACTIVE",
      accountId: data.accountId,
      poDate: new Date(data.poDate),
      validFrom,
      validTo,
      totalAmount: data.totalAmount ?? poTotal,
      status: data.status ?? "ORIGINAL",
      serviceType: data.serviceType ?? "SERVICES",
      billingType: data.billingType ?? "ONE_TIME",
      reimbursementLimit: data.reimbursementLimit ?? null,
      isActive: data.isActive ?? true,
      items: { create: data.items },
      employees: { create: data.employeeIds.map((id: string) => ({ employeeId: id })) },
    },
    include: { items: { include: { service: true } }, account: true, employees: { include: { employee: true } } },
  });

  if (["ORIGINAL", "AMENDED_ACTIVE"].includes(po.status) && hasTravelService(po)) {
    await createTravelRecordsFromPO(po.id);
  }

  await logAudit({
    entityType: "PurchaseOrder",
    entityId: po.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: po,
  });

  return res.status(201).json(po);
}

export async function updatePurchaseOrder(req: Request, res: Response) {
  // FINANCIAL IMMUTABILITY: Do not modify without accounting approval.
  const { id } = req.params;
  const existing = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { items: true, employees: true },
  });
  if (!existing) return res.status(404).json({ message: "PO not found" });
  if (existing.supersededByPoId) {
    return res.status(400).json({ message: "Superseded POs cannot be modified" });
  }

  const data = req.body as any;
  const metadataWhitelist = new Set(["poNumber", "poDate", "isActive", "validFrom", "validTo", "projectName", "poTitles", "projectStatus"]);
  const hasIrnGenerated = await prisma.invoice.count({
    where: { poId: id, irnStatus: "IRN_GENERATED" },
  });
  const locked = Boolean(existing.immutableAt) || (["AMENDED_ACTIVE"].includes(existing.status) && hasIrnGenerated > 0);
  const hasDisallowed = Object.keys(data).some((key) => {
    if (metadataWhitelist.has(key)) return false;
    if (key === "items" && hasIrnGenerated === 0) return false;
    return true;
  });
  if (locked && hasDisallowed) {
    return res.status(400).json({ message: "Only non-financial metadata fields can be edited after submission." });
  }
  if ((data.validFrom || data.validTo) && !(data.validFrom && data.validTo)) {
    return res.status(400).json({ message: "Both validFrom and validTo are required to update service period" });
  }
  if (data.validFrom && data.validTo) {
    const validFrom = new Date(data.validFrom);
    const validTo = new Date(data.validTo);
    if (Number.isNaN(validFrom.getTime()) || Number.isNaN(validTo.getTime())) {
      return res.status(400).json({ message: "Invalid service period dates" });
    }
    if (validTo < validFrom) {
      return res.status(400).json({ message: "End date cannot be before start date" });
    }
  }
  if (data.billingType === "REIMBURSEMENT_LIMIT" && (!data.reimbursementLimit || Number(data.reimbursementLimit) <= 0)) {
    return res.status(400).json({ message: "Reimbursement limit must be greater than 0" });
  }

  if (hasIrnGenerated > 0 && data.items) {
    return res.status(409).json({ message: "PO values are immutable after IRN generation" });
  }
  const poTotal = calculatePoTotal(data.items || existing.items || []);
  if (data.accountId) {
    const account = await prisma.account.findUnique({ where: { id: data.accountId } });
    if (!account || !account.isActive) {
      return res.status(400).json({ message: "Account not found or inactive" });
    }
  }
  if (data.employeeIds) {
    const employees = await prisma.employee.findMany({ where: { id: { in: data.employeeIds } } });
    if (employees.length !== data.employeeIds.length) {
      return res.status(400).json({ message: "Invalid employee selection" });
    }
  }
  if (data.items) {
    const services = await prisma.serviceType.findMany({ where: { id: { in: data.items.map((i: any) => i.serviceId) } } });
    const inactive = services.find((s) => !s.isActive);
    if (inactive) {
      return res.status(400).json({ message: "Inactive service cannot be used in PO" });
    }
  }
  const nextServiceType = data.serviceType ?? existing.serviceType;
  const nextAccountId = data.accountId ?? existing.accountId;
  const nextValidFrom = data.validFrom ? new Date(data.validFrom) : existing.validFrom;
  const nextValidTo = data.validTo ? new Date(data.validTo) : existing.validTo;
  if (nextServiceType === "TRAVEL" && ["ORIGINAL", "AMENDED_ACTIVE"].includes(existing.status)) {
    try {
      await ensureNoOverlappingTravelPo({
        vendorId: nextAccountId,
        validFrom: nextValidFrom,
        validTo: nextValidTo,
        excludePoId: existing.id,
      });
    } catch (err: any) {
      return res.status(409).json({ message: err.message || "Overlapping travel PO exists" });
    }
  }

  const po = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      poNumber: data.poNumber ?? existing.poNumber,
      projectName: data.projectName ?? existing.projectName,
      poTitles: data.poTitles ?? existing.poTitles,
      projectStatus: data.projectStatus ?? existing.projectStatus,
      accountId: data.accountId ?? existing.accountId,
      poDate: data.poDate ? new Date(data.poDate) : existing.poDate,
      validFrom: data.validFrom ? new Date(data.validFrom) : existing.validFrom,
      validTo: data.validTo ? new Date(data.validTo) : existing.validTo,
      totalAmount: data.totalAmount ?? existing.totalAmount,
      status: existing.status,
      serviceType: data.serviceType ?? existing.serviceType,
      billingType: data.billingType ?? existing.billingType,
      reimbursementLimit: data.reimbursementLimit ?? existing.reimbursementLimit,
      isActive: data.isActive ?? existing.isActive,
      items: data.items ? { deleteMany: {}, create: data.items } : undefined,
      employees: data.employeeIds
        ? { deleteMany: {}, create: data.employeeIds.map((employeeId: string) => ({ employeeId })) }
        : undefined,
    },
    include: { items: { include: { service: true } }, account: true, employees: { include: { employee: true } } },
  });

  if (["ORIGINAL", "AMENDED_ACTIVE"].includes(po.status) && hasTravelService(po)) {
    await createTravelRecordsFromPO(po.id);
  }

  await logAudit({
    entityType: "PurchaseOrder",
    entityId: po.id,
    action: AuditAction.UPDATE,
    userId: req.user!.id,
    before: existing,
    after: locked
      ? { ...po, auditReason: "Metadata correction after submission" }
      : po,
  });

  return res.json(po);
}

export async function approvePurchaseOrderHandler(req: Request, res: Response) {
  const { id } = req.params;
  try {
    const po = await approvePurchaseOrder(id);
    await logAudit({
      entityType: "PurchaseOrder",
      entityId: po.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      after: po,
    });
    return res.json(po);
  } catch (err: any) {
    const status = err?.status || 400;
    return res.status(status).json({ message: err.message || "Failed to approve PO" });
  }
}

export async function deletePurchaseOrder(req: Request, res: Response) {
  const { id } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { invoices: true, travelInvoices: true },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });
  if (po.projectStatus === "CANCELLED") {
    return res.status(405).json({ message: "Cancelled projects cannot be deleted" });
  }
  if (po.parentPoId || po.supersededByPoId) {
    return res.status(405).json({ message: "Amended/superseded POs cannot be deleted" });
  }
  const hasAnyInvoices = (po.invoices?.length || 0) > 0 || (po.travelInvoices?.length || 0) > 0;
  if (hasAnyInvoices) {
    return res.status(405).json({ message: "Delete invoices before deleting PO" });
  }
  await prisma.purchaseOrder.delete({ where: { id } });
  return res.json({ message: "Purchase order deleted" });
}

export async function createPurchaseOrderAmendment(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;
  try {
    const amended = await createTravelPOAmendment({
      originalPoId: id,
      amendmentStartDate: data.amendmentStartDate,
      newApprovedAmount: data.newApprovedAmount,
      reason: data.reason,
    });

    await logAudit({
      entityType: "PurchaseOrder",
      entityId: amended.id,
      action: AuditAction.CREATE,
      userId: req.user!.id,
      after: amended,
    });

    const chain = await prisma.purchaseOrder.findMany({
      where: {
        OR: [{ id }, { parentPoId: id }],
      },
      orderBy: { validFrom: "asc" },
    });
    return res.status(201).json({ amended, chain });
  } catch (err: any) {
    return res.status(400).json({ message: err.message || "Failed to amend purchase order" });
  }
}

export async function getPurchaseOrderAmendments(req: Request, res: Response) {
  const { id } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    select: { id: true, parentPoId: true },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });

  let rootId = po.id;
  let currentParent = po.parentPoId;
  while (currentParent) {
    const parent = await prisma.purchaseOrder.findUnique({
      where: { id: currentParent },
      select: { id: true, parentPoId: true },
    });
    if (!parent) break;
    rootId = parent.id;
    currentParent = parent.parentPoId;
  }

  const collectedIds = new Set<string>([rootId]);
  let frontier = [rootId];
  while (frontier.length > 0) {
    const children = await prisma.purchaseOrder.findMany({
      where: { parentPoId: { in: frontier } },
      select: { id: true },
    });
    const next = children.map((c) => c.id).filter((cid) => !collectedIds.has(cid));
    next.forEach((cid) => collectedIds.add(cid));
    frontier = next;
  }

  const chain = await prisma.purchaseOrder.findMany({
    where: { id: { in: Array.from(collectedIds) } },
    orderBy: { validFrom: "asc" },
  });

  const response = chain.map((entry) => {
    return {
      poId: entry.id,
      type: entry.id === rootId ? "ORIGINAL" : "AMENDMENT",
      validFrom: entry.validFrom,
      validTo: entry.validTo,
      totalAmount: entry.totalAmount,
      status: entry.status,
      parentPoId: entry.parentPoId ?? null,
    };
  });

  return res.json(response);
}
