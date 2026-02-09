import { Request, Response, NextFunction } from "express";

export function requireRole(roles: Array<"SUPER_ADMIN" | "ADMIN" | "USER">) {
  return (req: Request, res: Response, next: NextFunction) => {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ message: "Unauthorized" });
    }
    if (!roles.includes(user.role)) {
      return res.status(403).json({ message: "Forbidden" });
    }
    return next();
  };
}
