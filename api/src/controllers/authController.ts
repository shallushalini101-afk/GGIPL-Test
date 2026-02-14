import { Request, Response } from "express";
import bcrypt from "bcrypt";
import jwt, { SignOptions } from "jsonwebtoken";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { logAudit } from "../utils/audit";
import { AuditAction } from "@prisma/client";

function generateTokens(user: { id: string; role: string }) {
  const accessToken = jwt.sign(
    { id: user.id, role: user.role },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"] }
  );

  const refreshToken = jwt.sign(
    { id: user.id },
    env.JWT_REFRESH_SECRET,
    { expiresIn: "30d" } // Max possible, actual expiry handled by cookie maxAge if needed
  );

  return { accessToken, refreshToken };
}

function setRefreshCookie(res: Response, refreshToken: string, rememberMe: boolean) {
  const ttl = rememberMe ? env.REFRESH_TOKEN_TTL_LONG : env.REFRESH_TOKEN_TTL_SHORT;

  // Convert string TTL (e.g. "30d", "1d") to ms
  let maxAge: number | undefined;
  if (ttl.endsWith("d")) {
    maxAge = parseInt(ttl) * 24 * 60 * 60 * 1000;
  } else if (ttl.endsWith("h")) {
    maxAge = parseInt(ttl) * 60 * 60 * 1000;
  } else if (ttl.endsWith("m")) {
    maxAge = parseInt(ttl) * 60 * 1000;
  }

  res.cookie(env.COOKIE_NAME, refreshToken, {
    httpOnly: true,
    secure: false, // Set to false for local HTTP development
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

export async function login(req: Request, res: Response) {
  const { email, password, rememberMe } = req.body as { email: string; password: string; rememberMe?: boolean };
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.isActive) {
    return res.status(401).json({ message: "Invalid credentials" });
  }
  const valid = await bcrypt.compare(password, user.password);
  if (!valid) {
    return res.status(401).json({ message: "Invalid credentials" });
  }

  const { accessToken, refreshToken } = generateTokens(user);
  setRefreshCookie(res, refreshToken, !!rememberMe);

  await logAudit({
    entityType: "Auth",
    entityId: user.id,
    action: AuditAction.CREATE,
    userId: user.id,
    after: { email: user.email, role: user.role },
  });

  return res.json({ accessToken, user: { id: user.id, name: user.name, role: user.role } });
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

  const { accessToken, refreshToken } = generateTokens(user);
  setRefreshCookie(res, refreshToken, false);

  return res.status(201).json({ accessToken, user: { id: user.id, name: user.name, role: user.role } });
}

export async function refresh(req: Request, res: Response) {
  const refreshToken = req.cookies[env.COOKIE_NAME];
  if (!refreshToken) {
    return res.status(401).json({ message: "Refresh token missing" });
  }

  try {
    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET) as { id: string };
    const user = await prisma.user.findUnique({ where: { id: decoded.id } });

    if (!user || !user.isActive) {
      return res.status(401).json({ message: "User not found or inactive" });
    }

    const tokens = generateTokens(user);
    // Optional: Refresh token rotation - Re-set the cookie
    // For stateless, we just keep the same refresh token or issue a new one
    setRefreshCookie(res, tokens.refreshToken, true); // Keep it long-lived on refresh usually

    return res.json({ accessToken: tokens.accessToken });
  } catch (err) {
    return res.status(401).json({ message: "Invalid refresh token" });
  }
}

export async function logout(_req: Request, res: Response) {
  res.clearCookie(env.COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
  });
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
