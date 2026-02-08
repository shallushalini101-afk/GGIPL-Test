import { z } from "zod";

export const travelExpenseSchema = z.object({
  category: z.enum(["Flight", "Hotel", "Cab", "Train"]),
  description: z.string().min(1),
  fromDate: z.string().min(1),
  toDate: z.string().min(1),
  receiptNumber: z.string().min(1),
  quantity: z.number().int().positive(),
  rate: z.number().positive(),
  gstRate: z.number().nonnegative(),
  amount: z.number().nonnegative().optional(),
});

export const travelInvoiceSchema = z.object({
  trNumber: z.string().min(1).optional(),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  invoiceDate: z.string().min(1),
  subtotal: z.number().positive(),
  cgst: z.number().nonnegative(),
  sgst: z.number().nonnegative(),
  total: z.number().positive(),
  advancePaid: z.number().nonnegative().optional(),
  billsSubmitted: z.number().nonnegative().optional(),
  billsPendingSubmission: z.number().nonnegative().optional(),
  amendmentNeeded: z.number().nonnegative().optional(),
  invoicesRaised: z.number().nonnegative().optional(),
  billsNotYetInvoiced: z.number().nonnegative().optional(),
  poBalanceRemaining: z.number().nonnegative().optional(),
  items: z.array(travelExpenseSchema).min(1),
});

export const travelInvoiceUpdateSchema = travelInvoiceSchema.partial().extend({
  items: z.array(travelExpenseSchema).min(1).optional(),
});
