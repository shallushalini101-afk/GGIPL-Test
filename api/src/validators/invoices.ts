import { z } from "zod";

export const invoiceItemSchema = z.object({
  description: z.string().min(1),
  quantity: z.number().int().positive(),
  rate: z.number().positive(),
  hsnSac: z.string().min(1),
  cgstRate: z.number().nonnegative(),
  sgstRate: z.number().nonnegative(),
  igstRate: z.number().nonnegative().optional(),
  amount: z.number().positive(),
});

export const invoiceSchema = z.object({
  invoiceDate: z.string().min(1),
  invoiceId: z.string().uuid().optional(),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  taxType: z.enum(["CGST_SGST", "IGST"]).optional(),
  subtotal: z.number().optional(),
  cgst: z.number().optional(),
  sgst: z.number().optional(),
  igst: z.number().optional(),
  total: z.number().optional(),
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
