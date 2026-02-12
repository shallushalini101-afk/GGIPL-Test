import { Request, Response } from "express";
import bcrypt from "bcrypt";
import { prisma } from "../config/prisma";
import { logAudit } from "../utils/audit";
import { AuditAction, UserRole } from "@prisma/client";

export async function listUsers(_req: Request, res: Response) {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true, phone: true, label: true },
  });
  return res.json(users);
}

export async function createUser(req: Request, res: Response) {
  const data = req.body as {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    phone?: string[];
    label?: string;
    isActive?: boolean;
  };
  const existing = await prisma.user.findUnique({ where: { email: data.email } });
  if (existing) {
    return res.status(409).json({ message: "Email already exists. Use a different email." });
  }
  const passwordHash = await bcrypt.hash(data.password, 10);
  const user = await prisma.user.create({
    data: {
      name: data.name,
      email: data.email,
      password: passwordHash,
      role: data.role,
      phone: (data.phone || []) as any,
      label: data.label,
      isActive: data.isActive ?? true,
    },
  });

  await logAudit({
    entityType: "User",
    entityId: user.id,
    action: AuditAction.CREATE,
    userId: (req as any).user!.id,
    after: { id: user.id, email: user.email, role: user.role, isActive: user.isActive },
  });

  return res.status(201).json({ id: user.id, name: user.name, email: user.email, role: user.role });
}

export async function updateUser(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "User not found" });

  const data = req.body as Partial<{ name: string; role: UserRole; isActive: boolean; password: string; phone: string[]; label: string }>;
  if (existing.role === "SUPER_ADMIN" && data.isActive === false) {
    return res.status(400).json({ message: "Super Admin cannot be deactivated" });
  }
  if (data.role && (req as any).user?.role !== "SUPER_ADMIN") {
    return res.status(403).json({ message: "Only Super Admin can change roles" });
  }
  const updateData: any = { ...data };
  if (data.password) {
    updateData.password = await bcrypt.hash(data.password, 10);
  }

  const user = await prisma.user.update({ where: { id }, data: updateData });

  await logAudit({
    entityType: "User",
    entityId: user.id,
    action: AuditAction.UPDATE,
    userId: (req as any).user!.id,
    before: { id: existing.id, email: existing.email, role: existing.role, isActive: existing.isActive },
    after: { id: user.id, email: user.email, role: user.role, isActive: user.isActive },
  });

  return res.json({ id: user.id, name: user.name, email: user.email, role: user.role, isActive: user.isActive });
}

export async function deleteUser(req: Request, res: Response) {
  const { id } = req.params;
  const existing = await prisma.user.findUnique({ where: { id } });
  if (!existing) return res.status(404).json({ message: "User not found" });

  if (existing.role === "SUPER_ADMIN") {
    return res.status(400).json({ message: "Super Admin cannot be deleted" });
  }

  const user = await prisma.user.delete({ where: { id } });

  await logAudit({
    entityType: "User",
    entityId: user.id,
    action: AuditAction.DELETE,
    userId: (req as any).user!.id,
    before: { id: existing.id, isActive: existing.isActive },
    after: { id: user.id },
  });

  return res.json({ message: "User deleted" });
}
