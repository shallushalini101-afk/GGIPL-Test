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

export const invoiceItemSchema = z.object({
  description: safeTextField(500),
  quantity: positiveMoneyField,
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
      .min(4)
      .max(30)
       .regex(S_PREFIX_DOC_REGEX, "Invoice number must start with S- and follow format S-2026-001")
  ),
  invoiceDate: z.string().min(1),
  billingMonth: z.preprocess(
    (val) => {
      if (val === null || val === undefined) return null;
      const trimmed = String(val).trim();
      return trimmed === "" ? null : trimmed;
    },
    z.string().regex(BILLING_MONTH_REGEX, "Billing month must be in YYYY-MM format").nullable().optional()
  ),
  servicePeriodFrom: z.string().optional(),
  invoiceId: z.string().uuid().optional(),
  poId: z.string().uuid(),
  employeeId: z.string().uuid(),
  taxType: z.enum(["CGST_SGST", "IGST"]).optional(),
  subtotal: moneyField.optional(),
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
});

export const invoiceUpdateSchema = invoiceSchema.partial().extend({
  items: z.array(invoiceItemSchema).min(1).optional(),
}).omit({ poId: true });

export const travelInvoiceItemSchema = z.object({
  category: travelCategoryField,
  description: safeTextField(500).refine((value) => String(value || "").trim().length > 0, "Description is required"),
  fromDate: z.string().min(1, "From date is required"),
  toDate: z.string().min(1, "To date is required"),
  mode: safeTextField(100).refine((value) => String(value || "").trim().length > 0, "Mode is required"),
  receiptNo: safeTextField(100).refine((value) => String(value || "").trim().length > 0, "Receipt No is required"),
  amount: moneyField,
}).superRefine((val, ctx) => {
  const from = new Date(val.fromDate);
  const to = new Date(val.toDate);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["fromDate"], message: "Invalid travel dates" });
    return;
  }
  if (to < from) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["toDate"], message: "To date cannot be before from date" });
  }
});

