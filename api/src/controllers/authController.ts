import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt, { SignOptions } from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { logAudit } from "../utils/audit";
import { AuditAction } from "@prisma/client";

export async function login(req: Request, res: Response) {
  const { email, password } = req.body as { email: string; password: string };
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const expiresIn = env.JWT_EXPIRES_IN as SignOptions["expiresIn"];
  const token = jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, { expiresIn });

  await logAudit({
    entityType: "Auth",
    entityId: user.id,
    action: AuditAction.CREATE,
    userId: user.id,
    after: { email: user.email, role: user.role },
  });

  res.cookie("token", token, { httpOnly: true, sameSite: "lax" });
  return res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
}

export async function register(req: Request, res: Response) {
  const { name, email, password } = req.body as { name: string; email: string; password: string };
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({ message: "Email already registered" });
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: {
      name,
      email,
      password: passwordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  const expiresIn = env.JWT_EXPIRES_IN as SignOptions["expiresIn"];
  const token = jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, { expiresIn });

  res.cookie("token", token, { httpOnly: true, sameSite: "lax" });
  return res.status(201).json({ token, user: { id: user.id, name: user.name, role: user.role } });
}

export async function logout(_req: Request, res: Response) {
  res.cookie("token", "", { httpOnly: true, sameSite: "lax", expires: new Date(0) });
  return res.json({ message: "Logged out" });
}

export async function updateProfile(req: Request, res: Response) {
  const { name, email, password } = req.body as { name?: string; email?: string; password?: string };
  if (!name && !email && !password) {
    return res.status(400).json({ message: "No fields to update" });
  }

  const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
  if (!user) return res.status(404).json({ message: "User not found" });

  if (email && email !== user.email) {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ message: "Email already in use" });
  }

  const data: any = {};
  if (name) data.name = name;
  if (email) data.email = email;
  if (password) data.password = await bcrypt.hash(password, 10);

  const updated = await prisma.user.update({ where: { id: user.id }, data });
  return res.json({ id: updated.id, name: updated.name, email: updated.email, role: updated.role });
}

export async function me(req: Request, res: Response) {
  if (!req.user) return res.status(401).json({ message: "Unauthorized" });
  const user = await prisma.user.findUnique({ where: { id: req.user.id } });
  if (!user) return res.status(404).json({ message: "User not found" });
  return res.json({ id: user.id, name: user.name, role: user.role, email: user.email });
}
