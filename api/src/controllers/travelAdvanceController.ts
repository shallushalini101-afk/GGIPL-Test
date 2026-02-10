import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";
import { hasTravelService, filterTravelItems } from "../utils/travelService";
import { applyAdvancePayment, calculatePoTotal, ensureTravelRecordsForPo } from "../services/travelRecordService";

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

  const advance = await prisma.travelAdvance.create({
    data: {
      poId: data.poId,
      employeeId: data.employeeId,
      amount,
      usedAmount: 0,
      status: "OPEN",
    },
    include: { employee: true },
  });

  const travelItems = filterTravelItems(po.items || [], po.serviceType);
  const poTotal = calculatePoTotal(travelItems as Array<{ total: any }>);
  await ensureTravelRecordsForPo({
    poId: po.id,
    employeeIds: [data.employeeId],
    totalAllowedAmount: poTotal,
  });
  await applyAdvancePayment({ poId: po.id, employeeId: data.employeeId, amount });

  await logAudit({
    entityType: "TravelAdvance",
    entityId: advance.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: advance,
  });

  return res.status(201).json(advance);
}
