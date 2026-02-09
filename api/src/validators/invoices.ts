import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";

export const invoiceItemSchema = z.object({
  description: safeTextField(500),
  quantity: z.number().int().positive(),
  rate: moneyField,
  unit: z.string().min(1).optional(),
  hsnSac: z.string().min(1),
  cgstRate: moneyField.optional(),
  sgstRate: moneyField.optional(),
  igstRate: moneyField.optional(),
  taxableAmount: moneyField.optional(),
  cgstAmount: moneyField.optional(),
  sgstAmount: moneyField.optional(),
  igstAmount: moneyField.optional(),
  totalAmount: moneyField.optional(),
  amount: positiveMoneyField.optional(),
});

export const invoiceSchema = z.object({
  invoiceNumber: z.preprocess(
    (val) => (typeof val === "string" ? val.trim().toUpperCase() : val),
    z
      .string()
      .min(3)
      .max(30)
      .regex(/^[A-Z0-9][A-Z0-9/-]{2,29}$/, "Invoice number must be 3–30 characters and can contain A–Z, 0–9, /, -")
      .refine((value) => !value.startsWith("0") && !value.startsWith("/") && !value.startsWith("-"), "Invoice number cannot start with 0, /, or -")
  ),
  invoiceDate: z.string().min(1),
  invoiceId: z.string().uuid().optional(),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  taxType: z.enum(["CGST_SGST", "IGST"]).optional(),
  subtotal: z.number().optional(),
  cgst: moneyField.optional(),
  sgst: moneyField.optional(),
  igst: moneyField.optional(),
  total: moneyField.optional(),
  status: z.enum(["DRAFT", "SUBMITTED", "IRN_GENERATED"]).optional(),
  items: z.array(invoiceItemSchema).min(1),
  creditNoteApplications: z
    .array(
      z.object({
        creditNoteId: z.string().uuid(),
        applyTaxable: z.number().positive(),
      })
    )
    .optional(),
});

export const invoiceUpdateSchema = invoiceSchema.partial().extend({
  items: z.array(invoiceItemSchema).min(1).optional(),
});
