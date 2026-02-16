import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";

export const travelExpenseSchema = z.object({
  category: z.enum(["Flight", "Hotel", "Cab", "Train"]),
  description: safeTextField(500),
  fromDate: z.string().min(1),
  toDate: z.string().min(1),
  receiptNumber: z.string().min(1),
  quantity: z.number().int().positive(),
  rate: moneyField,
  gstRate: moneyField,
  amount: moneyField.optional(),
});

export const travelInvoiceSchema = z.object({
  trNumber: z.string().min(1),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  invoiceDate: z.string().min(1),
  status: z.enum(["DRAFT", "SUBMITTED", "PAID"]).optional(),
  subtotal: positiveMoneyField,
  cgst: moneyField,
  sgst: moneyField,
  total: positiveMoneyField,
  advancePaid: moneyField.optional(),
  billsSubmitted: moneyField.optional(),
  billsPendingSubmission: moneyField.optional(),
  amendmentNeeded: moneyField.optional(),
  invoicesRaised: moneyField.optional(),
  billsNotYetInvoiced: moneyField.optional(),
  poBalanceRemaining: moneyField.optional(),
  creditNoteApplications: z
    .array(
      z.object({
        creditNoteId: z.string().uuid(),
        applyTaxable: z.number().positive(),
      })
    )
    .optional(),
  debitNoteApplications: z
    .array(
      z.object({
        debitNoteId: z.string().uuid(),
        applyTaxable: z.number().positive(),
      })
    )
    .optional(),
  items: z.array(travelExpenseSchema).min(1),
});

export const travelInvoiceUpdateSchema = travelInvoiceSchema.partial().extend({
  items: z.array(travelExpenseSchema).min(1).optional(),
});
