import { z } from "zod";
import { moneyField } from "./common";

export const debitNoteSchema = z.object({
  referenceInvoiceId: z.string().uuid(),
  taxableAmount: moneyField,
}).strict();

export const debitNoteUpdateSchema = debitNoteSchema.partial().strict();
