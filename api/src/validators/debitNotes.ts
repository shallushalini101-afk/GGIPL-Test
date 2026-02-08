import { z } from "zod";

export const debitNoteSchema = z.object({
  referenceInvoiceId: z.string().uuid(),
  taxableAmount: z.number().nonnegative(),
}).strict();

export const debitNoteUpdateSchema = debitNoteSchema.partial().strict();
