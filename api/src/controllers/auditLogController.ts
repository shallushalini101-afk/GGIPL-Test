import { Request, Response } from "express";
import { prisma } from "../config/prisma";

export async function listAuditLogs(req: Request, res: Response) {
  const { entityType, entityId, dateFrom, dateTo } = req.query as any;
  const filters: any = {};
  if (entityType) filters.entityType = entityType;
  if (entityId) filters.entityId = entityId;
  if (dateFrom || dateTo) {
    filters.timestamp = {};
    if (dateFrom) filters.timestamp.gte = new Date(dateFrom);
    if (dateTo) filters.timestamp.lte = new Date(dateTo);
  }

  const logs = await prisma.auditLog.findMany({
    where: filters,
    include: { user: { select: { name: true, email: true } } },
    orderBy: { timestamp: "desc" },
  });

  return res.json(logs);
}
