import { z } from "zod";

export const poItemSchema = z.object({
  serviceId: z.string().uuid(),
  description: z.string().min(1),
  quantity: z.number().int().positive(),
  unitPrice: z.number().positive(),
  total: z.number().positive(),
  hsnSac: z.string().min(1),
  gstRate: z.number().nonnegative(),
});

export const purchaseOrderSchema = z.object({
  poNumber: z.string().min(1),
  accountId: z.string().uuid(),
  employeeIds: z.array(z.string().uuid()).min(1),
  poDate: z.string().min(1),
  validTill: z.string().min(1),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "ACTIVE", "CLOSED"]).optional(),
  serviceType: z.enum(["GOODS", "SERVICES", "TRAVEL"]),
  isActive: z.boolean().optional(),
  items: z.array(poItemSchema).min(1),
});

export const purchaseOrderUpdateSchema = purchaseOrderSchema.partial().extend({
  items: z.array(poItemSchema).min(1).optional(),
  employeeIds: z.array(z.string().uuid()).min(1).optional(),
});
