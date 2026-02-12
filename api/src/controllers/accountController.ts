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
  const pan = String(data.pan || "").toUpperCase();
  const gstNumber = String(data.gstNumber || "").toUpperCase();
  const duplicate = await prisma.account.findFirst({
    where: {
      OR: [
        { pan: { equals: pan, mode: "insensitive" } },
        { gstNumber: { equals: gstNumber, mode: "insensitive" } },
      ],
    },
    select: { id: true, pan: true, gstNumber: true },
  });
  if (duplicate) {
    const errors: Array<{ field: string; message: string }> = [];
    if (duplicate.pan?.toUpperCase() === pan) {
      errors.push({ field: "pan", message: "PAN already exists for another company." });
    }
    if (duplicate.gstNumber?.toUpperCase() === gstNumber) {
      errors.push({ field: "gstNumber", message: "GSTIN already exists for another company." });
    }
    return res.status(400).json({
      message: "Duplicate PAN/GSTIN.",
      errors: errors.length > 0 ? errors : [{ field: "pan", message: "PAN/GSTIN already exists for another company." }],
    });
  }
  const account = await prisma.account.create({
    data: {
      companyName: data.companyName,
      pan,
      gstNumber,
      isActive: data.isActive ?? true,
      email: data.email || null,
      phoneNumber: data.phoneNumber || null,
      contactPerson: data.contactPerson || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      stateCode: data.stateCode || null,
      pincode: data.pincode || null,
      gstJurisdiction: data.gstJurisdiction || null,
      gstRange: data.gstRange || null,
      gstDivision: data.gstDivision || null,
      gstCommissionerate: data.gstCommissionerate || null,
    },
  });

  if (req.user?.id) {
    try {
      await logAudit({
        entityType: "Account",
        entityId: account.id,
        action: AuditAction.CREATE,
        userId: req.user.id,
        after: account,
      });
    } catch (error) {
      console.error("Failed to log audit:", error);
    }
  }

  return res.status(201).json(account);
}

export async function updateAccount(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.account.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "Account not found" });

  const data = req.body as any;
  const pan = data.pan != null ? String(data.pan).toUpperCase() : existing.pan;
  const gstNumber = data.gstNumber != null ? String(data.gstNumber).toUpperCase() : existing.gstNumber;
  const duplicate = await prisma.account.findFirst({
    where: {
      id: { not: id },
      OR: [
        { pan: { equals: pan, mode: "insensitive" } },
        { gstNumber: { equals: gstNumber, mode: "insensitive" } },
      ],
    },
    select: { id: true, pan: true, gstNumber: true },
  });
  if (duplicate) {
    const errors: Array<{ field: string; message: string }> = [];
    if (duplicate.pan?.toUpperCase() === pan) {
      errors.push({ field: "pan", message: "PAN already exists for another company." });
    }
    if (duplicate.gstNumber?.toUpperCase() === gstNumber) {
      errors.push({ field: "gstNumber", message: "GSTIN already exists for another company." });
    }
    return res.status(400).json({
      message: "Duplicate PAN/GSTIN.",
      errors: errors.length > 0 ? errors : [{ field: "pan", message: "PAN/GSTIN already exists for another company." }],
    });
  }
  const account = await prisma.account.update({
    where: { id },
    data: {
      companyName: data.companyName ?? existing.companyName,
      pan,
      gstNumber,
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
