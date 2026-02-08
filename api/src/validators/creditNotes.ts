import { z } from "zod";

export const creditNoteItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().int().positive(),
  rate: z.number().positive(),
  hsnSac: z.string().min(1),
  amount: z.number().positive().optional(),
}).strict();

export const creditNoteSchema = z.object({
  invoiceId: z.string().uuid(),
  creditNoteDate: z.string().min(1),
  reason: z.string().min(1),
  items: z.array(creditNoteItemSchema).min(1),
}).strict();

export const creditNoteUpdateSchema = creditNoteSchema.partial().extend({
  items: z.array(creditNoteItemSchema).min(1).optional(),
}).strict();
