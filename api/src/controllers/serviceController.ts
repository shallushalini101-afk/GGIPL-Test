import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";

export async function listServices(req: Request, res: Response) {
  const services = await prisma.serviceType.findMany({
    orderBy: { name: "asc" },
  });
  return res.json(services);
}

export async function createService(req: Request, res: Response) {
  const data = req.body as any;
  const service = await prisma.serviceType.create({
    data: {
      name: data.name,
      code: data.code || null,
      hsnSac: data.hsnSac,
      defaultGst: data.defaultGst,
      description: data.description || null,
      isActive: data.isActive ?? true,
    },
  });

  await logAudit({
    entityType: "ServiceType",
    entityId: service.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: service,
  });

  return res.status(201).json(service);
}

export async function updateService(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.serviceType.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Service not found" });

  const data = req.body as any;
  const service = await prisma.serviceType.update({
    where: { id },
    data: {
      name: data.name ?? existing.name,
      code: data.code ?? existing.code,
      hsnSac: data.hsnSac ?? existing.hsnSac,
      defaultGst: data.defaultGst ?? existing.defaultGst,
      description: data.description ?? existing.description,
      isActive: data.isActive ?? existing.isActive,
    },
  });

  return res.json(service);
}

export async function deleteService(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.serviceType.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Service not found" });

  await prisma.serviceType.delete({ where: { id } });
  return res.json({ message: "Service deleted" });
}
