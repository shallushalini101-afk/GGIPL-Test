import { z } from "zod";
import { moneyField } from "./common";

export const debitNoteSchema = z.object({
  referenceInvoiceId: z.string().uuid(),
  debitNoteNumber: z.string().min(1).optional(),
  taxableAmount: moneyField,
}).strict();

export const debitNoteUpdateSchema = debitNoteSchema.partial().extend({
  debitNoteNumber: z.string().min(1).optional(),
}).strict();
