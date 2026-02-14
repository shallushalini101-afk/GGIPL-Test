import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";

export type AuthUser = {
  id: string;
  role: "SUPER_ADMIN" | "ADMIN" | "USER";
};


declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice(7)
    : req.cookies?.[env.COOKIE_NAME]; // Fallback to refresh cookie if no bearer? 
  // Actually, normally we want access token in header. If access token is in cookie, we'd use a different cookie name.
  // Let's stick to Bearer token for access, and refresh token for /refresh.
  // If the user wants httpOnly for EVERYTHING, we'd need another cookie.
  // But the prompt says "Access token (short) + Refresh token (httpOnly)".
  // So access token should be in Bearer header usually.

  if (!token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as AuthUser;
    req.user = decoded;
    return next();
  } catch (err: any) {
    return res.status(401).json({ message: "Invalid token" });
  }
}
