import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { hasTravelService, filterTravelItems } from "../utils/travelService";
import { calculatePoTotal, ensureTravelRecordsForPo, syncAdvanceUsage } from "../services/travelRecordService";

export async function listTravelAdvances(req: Request, res: Response) {
  const { poId, employeeId, status } = req.query as any;
  const where: any = {};
  if (poId) where.poId = poId;
  if (employeeId) where.employeeId = employeeId;
  if (status) where.status = status;

  const advances = await prisma.travelAdvance.findMany({
    where,
    include: { employee: true },
    orderBy: { createdAt: "desc" },
  });
  return res.json(advances);
}

export async function createTravelAdvance(req: Request, res: Response) {
  const data = req.body as any;
  try {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id: data.poId },
      include: { employees: true, items: { include: { service: true } } },
    });
    if (!po) return res.status(400).json({ message: "PO not found" });
    if (po.projectStatus === "CANCELLED") {
      return res.status(400).json({ message: "Project is cancelled. Action blocked." });
    }
    if (!hasTravelService(po)) {
      return res.status(400).json({ message: "Travel advance can only be created for POs with Travel service items" });
    }
    if (po.supersededByPoId) {
      return res.status(400).json({ message: "Cannot raise advance on superseded PO" });
    }
    const amount = Number(data.amount || 0);
    if (!data.employeeId) {
      return res.status(400).json({ message: "Employee is required" });
    }
    if (amount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const travelAdvanceData: any = {
      poId: data.poId,
      employeeId: data.employeeId,
      amount,
      usedAmount: 0,
      status: data.status || "OPEN",
    };

    const travelAdvance = await prisma.travelAdvance.create({
      data: travelAdvanceData,
      include: { purchaseOrder: true, employee: true },
    });

    const travelItems = filterTravelItems(po.items || [], po.serviceType);
    const poTotal = calculatePoTotal(travelItems as Array<{ total: any }>);
    await ensureTravelRecordsForPo({
      poId: po.id,
      employeeIds: [data.employeeId],
      totalAllowedAmount: poTotal,
    });
    await syncAdvanceUsage({ poId: data.poId, employeeId: data.employeeId });

    await logAudit({
      entityType: "TravelAdvance",
      entityId: travelAdvance.id,
      action: AuditAction.CREATE,
      userId: req.user!.id,
      after: travelAdvance,
    });

    return res.status(201).json(travelAdvance);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
}

export async function updateTravelAdvance(req: Request, res: Response) {
  const { id } = req.params;
  const data = req.body as any;

  try {
    const existing = await prisma.travelAdvance.findUnique({
      where: { id },
      include: { purchaseOrder: { include: { employees: true, items: { include: { service: true } } } } },
    });

    if (!existing) {
      return res.status(404).json({ message: "Travel advance not found" });
    }

    const po = existing.purchaseOrder;
    if (!po) return res.status(400).json({ message: "PO not found" });
    if (po.projectStatus === "CANCELLED") {
      return res.status(400).json({ message: "Project is cancelled. Action blocked." });
    }
    if (!hasTravelService(po)) {
      return res.status(400).json({ message: "Travel advance can only be updated for POs with Travel service items" });
    }

    const nextEmployeeId = data.employeeId ?? existing.employeeId;
    const amount = data.amount != null ? Number(data.amount) : Number(existing.amount || 0);
    if (amount <= 0) {
      return res.status(400).json({ message: "Amount must be greater than 0" });
    }

    const updated = await prisma.travelAdvance.update({
      where: { id },
      data: {
        employeeId: nextEmployeeId,
        amount,
        status: data.status ?? (existing.status as any),
      },
      include: { purchaseOrder: true, employee: true },
    });

    await syncAdvanceUsage({ poId: existing.poId, employeeId: existing.employeeId });
    if (nextEmployeeId !== existing.employeeId) {
      await syncAdvanceUsage({ poId: existing.poId, employeeId: nextEmployeeId });
    }

    await logAudit({
      entityType: "TravelAdvance",
      entityId: updated.id,
      action: AuditAction.UPDATE,
      userId: req.user!.id,
      before: existing,
      after: { ...updated, auditReason: "Travel advance updated" },
    });

    return res.json(updated);
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
}

export async function deleteTravelAdvance(req: Request, res: Response) {
  const { id } = req.params;

  try {
    const existing = await prisma.travelAdvance.findUnique({
      where: { id },
      include: { employee: true },
    });
    if (!existing) return res.status(404).json({ message: "Travel advance not found" });

    await prisma.travelAdvance.delete({ where: { id } });
    await syncAdvanceUsage({ poId: existing.poId, employeeId: existing.employeeId });

    await logAudit({
      entityType: "TravelAdvance",
      entityId: existing.id,
      action: AuditAction.DELETE,
      userId: req.user!.id,
      before: existing,
    });

    return res.json({ message: "Travel advance deleted" });
  } catch (error: any) {
    return res.status(500).json({ message: error.message });
  }
}
