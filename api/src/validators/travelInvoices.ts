import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";
import { normalizeTravelServiceType, TRAVEL_SERVICE_TYPES } from "../constants/travelServiceTypes";

const S_PREFIX_DOC_REGEX = /^S-[A-Z0-9][A-Z0-9/-]{1,27}$/;
const BILLING_MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

const travelCategoryField = z.preprocess(
  (val) => String(val ?? "").trim(),
  z
    .string()
    .min(1, "Category is required")
    .refine((value) => (TRAVEL_SERVICE_TYPES as readonly string[]).includes(normalizeTravelServiceType(value)), {
      message: `Category must be one of: ${TRAVEL_SERVICE_TYPES.join(", ")}`,
    })
);

export const travelExpenseSchema = z.object({
  category: travelCategoryField,
  description: safeTextField(500),
  fromDate: z.string().min(1),
  toDate: z.string().min(1),
  mode: z.string().max(100).optional(),
  receiptNumber: z.string().min(1),
  quantity: positiveMoneyField,
  rate: moneyField.optional(),
  gstRate: moneyField,
  amount: moneyField.optional(),
});

export const travelInvoiceSchema = z.object({
  trNumber: z.preprocess(
    (val) => (typeof val === "string" ? val.trim().toUpperCase() : val),
    z
      .string()
      .min(4)
      .max(30)
      .regex(S_PREFIX_DOC_REGEX, "Travel invoice number must start with S- and follow format S-2026-001")
  ),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  invoiceDate: z.string().min(1),
  billingMonth: z.preprocess(
    (val) => {
      if (val === null || val === undefined) return null;
      const trimmed = String(val).trim();
      return trimmed === "" ? null : trimmed;
    },
    z.string().regex(BILLING_MONTH_REGEX, "Billing month must be in YYYY-MM format").nullable().optional()
  ),
  // Deprecated legacy field; internalStatus is the canonical workflow status.
  status: z.enum(["DRAFT", "SUBMITTED", "PAID", "REJECTED", "CANCELLED"]).optional(),
  internalStatus: z.enum(["DRAFT", "SUBMITTED", "PAID", "REJECTED", "CANCELLED"]).optional(),
  irnStatus: z.enum(["IRN_DRAFT", "IRN_GENERATED", "IRN_CANCELLED"]).optional(),
  subtotal: positiveMoneyField,
  cgst: moneyField,
  sgst: moneyField,
  handlingDiscountEnabled: z.boolean().optional(),
  handlingDiscountPercent: moneyField.optional(),
  handlingDiscountAmount: moneyField.optional(),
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
        applyTaxable: positiveMoneyField,
      })
    )
    .optional(),
  debitNoteApplications: z
    .array(
      z.object({
        debitNoteId: z.string().uuid(),
        applyTaxable: positiveMoneyField,
      })
    )
    .optional(),
  items: z.array(travelExpenseSchema).min(1),
});

export const travelInvoiceUpdateSchema = travelInvoiceSchema.partial().extend({
  items: z.array(travelExpenseSchema).min(1).optional(),
});
