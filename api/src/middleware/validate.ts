import { Request, Response, NextFunction } from "express";
import { ZodSchema } from "zod";

export function validateBody(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const errors = result.error.issues.map((issue) => ({
        field: String(issue.path?.[0] ?? "root"),
        message: issue.message,
      }));
      return res.status(400).json({ message: "Validation error", errors });
    }
    req.body = result.data;
    return next();
  };
}
