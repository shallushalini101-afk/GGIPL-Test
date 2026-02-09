import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, POStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { calculatePoTotal, ensureTravelRecordsForPo } from "../services/travelRecordService";
import { mapPurchaseOrderItemsToInvoiceItems } from "../services/invoiceItemMapper";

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
    },
    orderBy: { poDate: "desc" },
  });
  const enriched = pos.map((po) => {
    const poAmount = po.items.reduce((sum, item) => sum + Number(item.total || 0), 0);
    const invoicedAmount = po.invoices
      .filter((inv) => inv.irnStatus !== "CANCELLED")
      .reduce((sum, inv) => sum + Number(inv.subtotal || 0), 0);
    const balanceAmount = Math.max(0, poAmount - invoicedAmount);
    return { ...po, poAmount, invoicedAmount, balanceAmount };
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
    },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });
  const poAmount = po.items.reduce((sum, item) => sum + Number(item.total || 0), 0);
  const invoicedAmount = po.invoices
    .filter((inv) => inv.irnStatus !== "CANCELLED")
    .reduce((sum, inv) => sum + Number(inv.subtotal || 0), 0);
  const balanceAmount = Math.max(0, poAmount - invoicedAmount);
  return res.json({ ...po, poAmount, invoicedAmount, balanceAmount });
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
  const startDate = new Date(data.startDate);
  const endDate = new Date(data.endDate);
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    return res.status(400).json({ message: "Invalid service period dates" });
  }
  if (endDate < startDate) {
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

  const poTotal = calculatePoTotal(data.items || []);
  const po = await prisma.purchaseOrder.create({
    data: {
      poNumber: data.poNumber,
      accountId: data.accountId,
      poDate: new Date(data.poDate),
      startDate,
      endDate,
      validTill: endDate,
      status: data.status ?? "DRAFT",
      serviceType: data.serviceType ?? "SERVICES",
      billingType: data.billingType ?? "ONE_TIME",
      reimbursementLimit: data.reimbursementLimit ?? null,
      isActive: data.isActive ?? true,
      items: { create: data.items },
      employees: { create: data.employeeIds.map((id: string) => ({ employeeId: id })) },
    },
    include: { items: { include: { service: true } }, account: true, employees: { include: { employee: true } } },
  });

  if ((po.status === "APPROVED" || po.status === "ACTIVE") && po.serviceType === "TRAVEL" && data.employeeIds?.length) {
    await ensureTravelRecordsForPo({ poId: po.id, employeeIds: data.employeeIds, totalAllowedAmount: poTotal });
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

  const data = req.body as any;
  const metadataWhitelist = new Set(["poNumber", "poDate", "isActive", "startDate", "endDate"]);
  const locked = Boolean(existing.immutableAt) || ["SUBMITTED", "APPROVED", "ACTIVE", "CLOSED"].includes(existing.status);
  const hasDisallowed = Object.keys(data).some((key) => !metadataWhitelist.has(key));
  if (locked && hasDisallowed) {
    return res.status(400).json({ message: "Only non-financial metadata fields can be edited after submission." });
  }
  if ((data.startDate || data.endDate) && !(data.startDate && data.endDate)) {
    return res.status(400).json({ message: "Both start and end date are required to update service period" });
  }
  if (data.startDate && data.endDate) {
    const startDate = new Date(data.startDate);
    const endDate = new Date(data.endDate);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      return res.status(400).json({ message: "Invalid service period dates" });
    }
    if (endDate < startDate) {
      return res.status(400).json({ message: "End date cannot be before start date" });
    }
  }
  if (data.billingType === "REIMBURSEMENT_LIMIT" && (!data.reimbursementLimit || Number(data.reimbursementLimit) <= 0)) {
    return res.status(400).json({ message: "Reimbursement limit must be greater than 0" });
  }

  const issuedInvoices = await prisma.invoice.count({
    where: { poId: id, irnStatus: { not: "CANCELLED" } },
  });
  if (issuedInvoices > 0 && data.items) {
    return res.status(409).json({ message: "PO values are immutable after first invoice" });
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

  const po = await prisma.purchaseOrder.update({
    where: { id },
    data: {
      poNumber: data.poNumber ?? existing.poNumber,
      accountId: data.accountId ?? existing.accountId,
      poDate: data.poDate ? new Date(data.poDate) : existing.poDate,
      startDate: data.startDate ? new Date(data.startDate) : existing.startDate,
      endDate: data.endDate ? new Date(data.endDate) : existing.endDate,
      validTill: data.endDate ? new Date(data.endDate) : existing.validTill,
      status: data.status ?? existing.status,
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

  if ((po.status === "APPROVED" || po.status === "ACTIVE") && po.serviceType === "TRAVEL" && data.employeeIds?.length) {
    await ensureTravelRecordsForPo({ poId: po.id, employeeIds: data.employeeIds, totalAllowedAmount: poTotal });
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

export async function deletePurchaseOrder(req: Request, res: Response) {
  const { id } = req.params;
  const po = await prisma.purchaseOrder.findUnique({
    where: { id },
    include: { invoices: true },
  });
  if (!po) return res.status(404).json({ message: "PO not found" });
  const hasIssuedInvoices = po.invoices.some((inv) => inv.irnStatus !== "CANCELLED");
  if (po.status !== "DRAFT" || hasIssuedInvoices || po.immutableAt) {
    return res.status(405).json({ message: "Submitted documents cannot be deleted. Use cancel instead." });
  }
  await prisma.purchaseOrder.delete({ where: { id } });
  return res.json({ message: "Purchase order deleted" });
}
