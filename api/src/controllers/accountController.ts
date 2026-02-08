import { Request, Response } from "express";
import { prisma } from "../config/prisma";
import { AuditAction } from "@prisma/client";
import { logAudit } from "../utils/audit";

export async function listAccounts(_req: Request, res: Response) {
  const accounts = await prisma.account.findMany({
    orderBy: { companyName: "asc" },
  });
  return res.json(accounts);
}

export async function createAccount(req: Request, res: Response) {
  const data = req.body as any;
  const account = await prisma.account.create({
    data: {
      companyName: data.companyName,
      pan: data.pan,
      gstNumber: data.gstNumber,
      isActive: data.isActive ?? true,
      email: data.email,
      phoneNumber: data.phoneNumber,
      contactPerson: data.contactPerson || null,
      address: data.address,
      city: data.city,
      state: data.state,
      stateCode: data.stateCode,
      pincode: data.pincode,
      gstJurisdiction: data.gstJurisdiction,
      gstRange: data.gstRange,
      gstDivision: data.gstDivision,
      gstCommissionerate: data.gstCommissionerate,
    },
  });

  await logAudit({
    entityType: "Account",
    entityId: account.id,
    action: AuditAction.CREATE,
    userId: req.user!.id,
    after: account,
  });

  return res.status(201).json(account);
}

export async function updateAccount(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Account not found" });

  const data = req.body as any;
  const account = await prisma.account.update({
    where: { id },
    data: {
      companyName: data.companyName ?? existing.companyName,
      pan: data.pan ?? existing.pan,
      gstNumber: data.gstNumber ?? existing.gstNumber,
      isActive: data.isActive ?? existing.isActive,
      email: data.email ?? existing.email,
      phoneNumber: data.phoneNumber ?? existing.phoneNumber,
      contactPerson: data.contactPerson ?? existing.contactPerson,
      address: data.address ?? existing.address,
      city: data.city ?? existing.city,
      state: data.state ?? existing.state,
      stateCode: data.stateCode ?? existing.stateCode,
      pincode: data.pincode ?? existing.pincode,
      gstJurisdiction: data.gstJurisdiction ?? existing.gstJurisdiction,
      gstRange: data.gstRange ?? existing.gstRange,
      gstDivision: data.gstDivision ?? existing.gstDivision,
      gstCommissionerate: data.gstCommissionerate ?? existing.gstCommissionerate,
    },
  });

  return res.json(account);
}

export async function deleteAccount(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Account not found" });

  const used = await prisma.purchaseOrder.count({ where: { accountId: id } });
  if (used > 0) {
    return res.status(400).json({ message: "Account is used in Purchase Orders and cannot be deleted" });
  }

  await prisma.account.delete({ where: { id } });
  return res.json({ message: "Account deleted" });
}
