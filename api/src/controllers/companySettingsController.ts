import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";

export async function getCompanySettings(_req: Request, res: Response) {
  const settings = await prisma.companySettings.findFirst();
  return res.json(settings);
}

export async function updateCompanySettings(req: Request, res: Response) {
  const existing = await prisma.companySettings.findFirst();
  const data = req.body as any;
  if (data.logoUrl === "") data.logoUrl = null;
  if (!data.legalName) {
    data.legalName = data.companyName;
  }

  let settings;
  if (!existing) {
    settings = await prisma.companySettings.create({ data });
    await logAudit({
      entityType: "CompanySettings",
      entityId: settings.id,
      action: AuditAction.CREATE,
      userId: req.user!.id,
      after: settings,
    });
  } else {
    settings = await prisma.companySettings.update({ where: { id: existing.id }, data });
  }

  return res.json(settings);
}

export async function deleteCompanySettings(req: Request, res: Response) {
  const existing = await prisma.companySettings.findFirst();
  if (!existing) return res.status(404).json({ message: "Company settings not found" });

  await prisma.companySettings.delete({ where: { id: existing.id } });
  return res.json({ message: "Company settings deleted" });
}
