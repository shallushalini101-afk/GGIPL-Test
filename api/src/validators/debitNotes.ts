import { z } from "zod";

export const debitNoteSchema = z.object({
  referenceInvoiceId: z.string().uuid(),
  taxableAmount: z.number().nonnegative(),
  cgst: z.number().nonnegative(),
  sgst: z.number().nonnegative(),
  igst: z.number().nonnegative(),
});

export const debitNoteUpdateSchema = debitNoteSchema.partial();
