import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";

export const creditNoteSchema = z.object({
  invoiceId: z.string().uuid(),
  poNumber: z.string().min(1),
  poDate: z.string().min(1),
  creditNoteNumber: z.string().min(1).optional(),
  creditNoteDate: z.string().min(1),
  reason: safeTextField(500).optional(),
  baseAmount: positiveMoneyField,
  gstType: z.enum(["CGST_SGST", "IGST"]),
  gstRate: moneyField,
}).strict();

export const creditNoteUpdateSchema = creditNoteSchema.partial().extend({
  creditNoteNumber: z.string().min(1).optional(),
  baseAmount: positiveMoneyField.optional(),
  gstType: z.enum(["CGST_SGST", "IGST"]).optional(),
  gstRate: moneyField.optional(),
}).strict();
