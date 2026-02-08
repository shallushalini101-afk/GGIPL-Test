import { z } from "zod";

export const creditNoteItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().int().positive(),
  rate: z.number().positive(),
  hsnSac: z.string().min(1),
  cgstRate: z.number().nonnegative(),
  sgstRate: z.number().nonnegative(),
  amount: z.number().positive().optional(),
});

export const creditNoteSchema = z.object({
  invoiceId: z.string().uuid(),
  creditNoteDate: z.string().min(1),
  reason: z.string().min(1),
  items: z.array(creditNoteItemSchema).min(1),
});

export const creditNoteUpdateSchema = creditNoteSchema.partial().extend({
  items: z.array(creditNoteItemSchema).min(1).optional(),
});
