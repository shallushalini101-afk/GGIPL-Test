import { z } from "zod";

export const serviceSchema = z.object({
  name: z.string().min(1),
  code: z.string().min(1).optional(),
  hsnSac: z.string().min(1),
  defaultGst: z.number().nonnegative(),
  description: z.string().optional(),
  isActive: z.boolean().optional(),
});

export const serviceUpdateSchema = serviceSchema.partial();
