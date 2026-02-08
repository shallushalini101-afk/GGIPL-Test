import { Request, Response } from "express";

export function forbidMutation(_req: Request, res: Response) {
  return res.status(403).json({ message: "Mutations are disabled for this resource." });
}
