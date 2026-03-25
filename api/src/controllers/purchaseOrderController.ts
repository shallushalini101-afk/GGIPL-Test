import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction, POStatus } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { calculatePoTotal, createTravelRecordsFromPO } from "../services/travelRecordService";
import { hasTravelService, isTravelItem } from "../utils/travelService";
import { mapPurchaseOrderItemsToInvoiceItems } from "../services/invoiceItemMapper";
import { approvePurchaseOrder, createTravelPOAmendment, ensureNoOverlappingTravelPo } from "../services/purchaseOrderService";

export async function listPurchaseOrders(req: Request, res: Response) {
  const { dateFrom, dateTo, status, employeeId, accountId, search } = req.query as any;
  const filters: any = {};
  if (status) filters.status = status as POStatus;
  if (accountId) filters.accountId = accountId;
  if (employeeId) {
    filters.employees = { some: { employeeId } };
  }
  if (search) {
    const q = search.trim();
    const searchFilter = {
      OR: [
        { poNumber: { contains: q, mode: "insensitive" } },
        { account: { companyName: { contains: q, mode: "insensitive" } } },
        { employees: { some: { employee: { name: { contains: q, mode: "insensitive" } } } } },
      ],
    };
    filters.AND = filters.AND ? [...filters.AND, searchFilter] : [searchFilter];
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
    orderBy: { createdAt: "desc" },
  });
  const poIds = pos.map((po) => po.id);
  const advances = await prisma.travelAdvance.findMany({
    where: { poId: { in: poIds } },
    select: { poId: true, amount: true },
  });
  const advanceByPo = new Map<string, number>();
  advances.forEach((row) => {
    advanceByPo.set(row.poId, (advanceByPo.get(row.poId) || 0) + Number(row.amount || 0));
  });
  const travelInvoices = await prisma.travelInvoice.findMany({
    where: { poId: { in: poIds } },
    select: { poId: true, total: true, internalStatus: true },
  });
  const travelInvByPo = new Map<string, number>();
  travelInvoices.forEach((inv) => {
    if (inv.internalStatus === "CANCELLED") return;
    travelInvByPo.set(inv.poId, (travelInvByPo.get(inv.poId) || 0) + Number(inv.total || 0));
  });
  const parentMap = new Map<string, string | null>(pos.map((po) => [po.id, po.parentPoId || null]));
  let missingParents = Array.from(new Set(pos.map((po) => po.parentPoId).filter(Boolean))) as string[];
  while (missingParents.length > 0) {
    const parents = await prisma.purchaseOrder.findMany({
      where: { id: { in: missingParents } },
      select: { id: true, parentPoId: true },
    });
    missingParents = [];
    parents.forEach((p) => {
      if (!parentMap.has(p.id)) {
        parentMap.set(p.id, p.parentPoId || null);
      }
      if (p.parentPoId && !parentMap.has(p.parentPoId)) {
        missingParents.push(p.parentPoId);
      }
    });
  }
  const amendCache = new Map<string, number>();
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
  const getAmendmentNumber = (poId: string) => {
    if (amendCache.has(poId)) return amendCache.get(poId)!;
    let count = 0;
    let current = parentMap.get(poId) || null;
    while (current) {
      count += 1;
      current = parentMap.get(current) || null;
    }
    amendCache.set(poId, count);
    return count;
  };
  const allPos = await prisma.purchaseOrder.findMany({
    select: { id: true, parentPoId: true, totalAmount: true },
  });
  const allParentMap = new Map<string, string | null>(allPos.map((po) => [po.id, po.parentPoId || null]));
  const allRootCache = new Map<string, string>();
  const allAmendCache = new Map<string, number>();

  const getAllRootId = (poId: string) => {
    if (allRootCache.has(poId)) return allRootCache.get(poId)!;
    let current = poId;
    let parent = allParentMap.get(current) || null;
    while (parent) {
      current = parent;
      parent = allParentMap.get(current) || null;
    }
    allRootCache.set(poId, current);
    return current;
  };

  const getAllAmendmentNumber = (poId: string) => {
    if (allAmendCache.has(poId)) return allAmendCache.get(poId)!;
    let count = 0;
    let current = allParentMap.get(poId) || null;
    while (current) {
      count += 1;
      current = allParentMap.get(current) || null;
    }
    allAmendCache.set(poId, count);
    return count;
  };

  const cumulativeByRoot = new Map<string, number>();
  const breakdownByRoot = new Map<string, Array<{ amendmentNumber: number; totalAmount: number }>>();
  allPos.forEach((po) => {
    const rootId = getAllRootId(po.id);
    const total = Number(po.totalAmount || 0);
    cumulativeByRoot.set(rootId, (cumulativeByRoot.get(rootId) || 0) + total);
    const entry = { amendmentNumber: getAllAmendmentNumber(po.id), totalAmount: total };
    const list = breakdownByRoot.get(rootId) || [];
    list.push(entry);
    breakdownByRoot.set(rootId, list);
  });
  breakdownByRoot.forEach((list, key) => {
    list.sort((a, b) => a.amendmentNumber - b.amendmentNumber);
    breakdownByRoot.set(key, list);
  });
  const allInvoices = await prisma.invoice.findMany({
    select: { poId: true, subtotal: true, irnStatus: true },
  });
  const cumulativeInvoicedByRoot = new Map<string, number>();
  allInvoices.forEach((inv) => {
    if (!inv.poId) return;
    if (inv.irnStatus === "CANCELLED") return;
    const rootId = getAllRootId(inv.poId);
    const subtotal = Number(inv.subtotal || 0);
    cumulativeInvoicedByRoot.set(rootId, (cumulativeInvoicedByRoot.get(rootId) || 0) + subtotal);
  });
  const allAdvances = await prisma.travelAdvance.findMany({
    select: { poId: true, amount: true },
  });
  const cumulativeAdvanceByRoot = new Map<string, number>();
  allAdvances.forEach((row) => {
    if (!row.poId) return;
    const rootId = getAllRootId(row.poId);
    cumulativeAdvanceByRoot.set(rootId, (cumulativeAdvanceByRoot.get(rootId) || 0) + Number(row.amount || 0));
  });
  const allTravelInvoices = await prisma.travelInvoice.findMany({
    select: { poId: true, total: true, internalStatus: true },
  });
  const cumulativeTravelInvByRoot = new Map<string, number>();
  allTravelInvoices.forEach((inv) => {
    if (!inv.poId) return;
    if (inv.internalStatus === "CANCELLED") return;
    const rootId = getAllRootId(inv.poId);
    cumulativeTravelInvByRoot.set(rootId, (cumulativeTravelInvByRoot.get(rootId) || 0) + Number(inv.total || 0));
  });

  const enriched = pos.map((po) => {
    const poAmount = Number(po.totalAmount || 0);
    const invoicedAmount = po.invoices
      .filter((inv) => inv.irnStatus !== "CANCELLED")
      .reduce((sum, inv) => sum + Number(inv.subtotal || 0), 0);
    const balanceAmount = Math.max(0, poAmount - invoicedAmount);
    const rootId = getRootId(po.id);
    const cumulativeAmount = cumulativeByRoot.get(rootId) || poAmount;
    const cumulativeInvoicedAmount = cumulativeInvoicedByRoot.get(rootId) || 0;
    const cumulativeAdv = cumulativeAdvanceByRoot.get(rootId) || 0;
    const cumulativeTrInv = cumulativeTravelInvByRoot.get(rootId) || 0;
    const totalUtilized = cumulativeInvoicedAmount + cumulativeAdv + cumulativeTrInv;
    const cumulativeBalanceAmount = Math.max(0, cumulativeAmount - totalUtilized);
    return {
      ...po,
      poAmount,
      cumulativeAmount,
      cumulativeBreakdown: breakdownByRoot.get(rootId) || [],
      cumulativeInvoicedAmount,
      cumulativeBalanceAmount,
      invoicedAmount,
      balanceAmount,
      hasAmendments: (po.amendments || []).length > 0,
      isAmended: Boolean(po.parentPoId || po.supersededByPoId),
      amendmentNumber: getAmendmentNumber(po.id),
      hasTravelAdvance: advanceByPo.has(po.id),
      advanceIssued: advanceByPo.get(po.id) || 0,
      travelInvoicedAmount: travelInvByPo.get(po.id) || 0,
      cumulativeAdvanceIssued: cumulativeAdvanceByRoot.get(rootId) || 0,
      cumulativeTravelInvoicedAmount: cumulativeTravelInvByRoot.get(rootId) || 0,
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

  let amendmentNumber = 0;
  let currentParent = po.parentPoId;
  while (currentParent) {
    amendmentNumber += 1;
    const parent = await prisma.purchaseOrder.findUnique({
      where: { id: currentParent },
      select: { id: true, parentPoId: true },
    });
    if (!parent) break;
    currentParent = parent.parentPoId;
  }

  let rootId = po.id;
  currentParent = po.parentPoId;
  while (currentParent) {
    rootId = currentParent;
    const parent = await prisma.purchaseOrder.findUnique({
      where: { id: currentParent },
      select: { id: true, parentPoId: true },
    });
    if (!parent) break;
    currentParent = parent.parentPoId;
  }

  const chain = await prisma.purchaseOrder.findMany({
    where: { OR: [{ id: rootId }, { parentPoId: rootId }] },
    select: { id: true, totalAmount: true },
  });
  const cumulativeAmount = chain.reduce((sum, row) => sum + Number(row.totalAmount || 0), 0);

  const travels = await prisma.travelInvoice.findMany({
    where: { poId: po.id, internalStatus: { not: "CANCELLED" } },
    select: { total: true },
  });
  const travelInvoicedAmount = travels.reduce((sum, t) => sum + Number(t.total || 0), 0);
  const advs = await prisma.travelAdvance.findMany({
    where: { poId: po.id },
    select: { amount: true },
  });
  const advanceIssued = advs.reduce((sum, a) => sum + Number(a.amount || 0), 0);

  // Cumulative for whole chain
  const chainIds = chain.map(c => c.id);
  const cTravels = await prisma.travelInvoice.findMany({
    where: { poId: { in: chainIds }, internalStatus: { not: "CANCELLED" } },
    select: { total: true },
  });
  const cumulativeTravelInvoicedAmount = cTravels.reduce((sum, t) => sum + Number(t.total || 0), 0);
  const cAdvs = await prisma.travelAdvance.findMany({
    where: { poId: { in: chainIds } },
    select: { amount: true },
  });
  const cumulativeAdvanceIssued = cAdvs.reduce((sum, a) => sum + Number(a.amount || 0), 0);
  const cInvoices = await prisma.invoice.findMany({
    where: { poId: { in: chainIds }, irnStatus: { not: "CANCELLED" } },
    select: { subtotal: true },
  });
  const cumulativeInvoicedAmount = cInvoices.reduce((sum, i) => sum + Number(i.subtotal || 0), 0);

  return res.json({
    ...po,
    poAmount,
    cumulativeAmount,
    invoicedAmount,
    balanceAmount,
    hasAmendments: (po.amendments || []).length > 0,
    isAmended: Boolean(po.parentPoId || po.supersededByPoId),
    amendmentNumber,
    hasTravelAdvance: Boolean(advance),
    advanceIssued,
    travelInvoicedAmount,
    cumulativeAdvanceIssued,
    cumulativeTravelInvoicedAmount,
    cumulativeInvoicedAmount,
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
  const serviceMap = new Map(services.map((s) => [s.id, s]));
  const hasNonTravelReimbursementItem = (data.items || []).some((item: any) => {
    if (item.billingType !== "REIMBURSEMENT_LIMIT") return false;
    const service = serviceMap.get(item.serviceId);
    return !isTravelItem({ service: { name: service?.name }, description: item.description });
  });
  if (hasNonTravelReimbursementItem) {
    return res.status(400).json({ message: "Reimbursement Limit billing type is allowed only for Travel services." });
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
      reimbursementLimit: data.reimbursementLimit ?? null,
      reportingManager: data.reportingManager ?? null,
      isActive: data.isActive ?? true,
      items: {
        create: data.items.map((i: any) => ({
          serviceId: i.serviceId,
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.total,
          hsnSac: i.hsnSac,
          gstRate: i.gstRate || 0,
          billingType: i.billingType || "MONTHLY_FEE",
        })),
      },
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
  const hasIrnGenerated = await prisma.invoice.count({
    where: { poId: id, irnStatus: "GENERATED" },
  });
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
    const serviceMap = new Map(services.map((s) => [s.id, s]));
    const hasNonTravelReimbursementItem = (data.items || []).some((item: any) => {
      if (item.billingType !== "REIMBURSEMENT_LIMIT") return false;
      const service = serviceMap.get(item.serviceId);
      return !isTravelItem({ service: { name: service?.name }, description: item.description });
    });
    if (hasNonTravelReimbursementItem) {
      return res.status(400).json({ message: "Reimbursement Limit billing type is allowed only for Travel services." });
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
      reimbursementLimit: data.reimbursementLimit ?? existing.reimbursementLimit,
      reportingManager: data.reportingManager ?? existing.reportingManager,
      isActive: data.isActive ?? existing.isActive,
      items: data.items ? {
        deleteMany: {},
        create: data.items.map((i: any) => ({
          serviceId: i.serviceId,
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
          total: i.total,
          hsnSac: i.hsnSac,
          gstRate: i.gstRate || 0,
          billingType: i.billingType || "MONTHLY_FEE",
        })),
      } : undefined,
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
    after: po,
  });

  return res.json(po);
}

export async function approvePurchaseOrderHandler(req: Request, res: Response) {
  return res.status(400).json({ message: "Approval is no longer required" });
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
      newApprovedAmount: data.newApprovedAmount ?? data.totalAmount,
      reason: data.reason,
      poNumber: data.poNumber,
      projectName: data.projectName,
      poTitles: data.poTitles,
      projectStatus: data.projectStatus,
      accountId: data.accountId,
      poDate: data.poDate,
      validTo: data.validTo,
      serviceType: data.serviceType,
      billingType: data.billingType,
      reimbursementLimit: data.reimbursementLimit,
      isActive: data.isActive,
      items: data.items,
      employeeIds: data.employeeIds,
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
    include: {
      items: { include: { service: true } },
    },
  });

  const parentMap = new Map<string, string | null>(
    chain.map((entry) => [entry.id, entry.parentPoId ?? null])
  );
  const amendmentNumberFor = (poId: string) => {
    let count = 0;
    let current = parentMap.get(poId) || null;
    while (current) {
      count += 1;
      current = parentMap.get(current) || null;
    }
    return count;
  };
  const response = chain.map((entry) => {
    return {
      poId: entry.id,
      type: entry.id === rootId ? "ORIGINAL" : "AMENDMENT",
      amendmentNumber: amendmentNumberFor(entry.id),
      validFrom: entry.validFrom,
      validTo: entry.validTo,
      totalAmount: entry.totalAmount,
      status: entry.status,
      parentPoId: entry.parentPoId ?? null,
      items: (entry.items || []).map((i) => ({
        serviceName: i.service?.name || i.description || "Service",
        billingType: i.billingType || null,
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        total: i.total,
      })),
    };
  });

  return res.json(response);
}
