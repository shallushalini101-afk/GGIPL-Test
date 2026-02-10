import { z } from "zod";
import { safeTextField } from "./common";

export const serviceSchema = z.object({
  name: z.string().min(1),
  hsnSac: z.string().min(1),
  defaultGst: z.number().nonnegative(),
  description: safeTextField(500).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});

export const serviceUpdateSchema = serviceSchema.partial();
