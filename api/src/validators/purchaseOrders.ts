import { z } from "zod";
import { moneyField, safeTextField } from "./common";

const decimalTwoPlaces = (value: number) => Number.isInteger(Number(value) * 100);

export const poItemSchema = z.object({
  serviceId: z.string().uuid("Service is required"),
  description: safeTextField(500).refine((value) => String(value || "").trim().length > 0, "Item description is required"),
  quantity: z.number({ required_error: "Quantity is required", invalid_type_error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .positive("Quantity must be greater than 0"),
  unitPrice: z.number({ required_error: "Unit price is required", invalid_type_error: "Unit price must be a number" })
    .nonnegative("Unit price cannot be negative")
    .refine(decimalTwoPlaces, "Max 2 decimal places"),
  total: z.number({ required_error: "Total is required", invalid_type_error: "Total must be a number" })
    .positive("Total must be greater than 0")
    .refine(decimalTwoPlaces, "Max 2 decimal places"),
  hsnSac: z.string().min(1, "HSN/SAC is required"),
  gstRate: z.number({ required_error: "GST rate is required", invalid_type_error: "GST rate must be a number" })
    .nonnegative("GST rate cannot be negative")
    .refine(decimalTwoPlaces, "Max 2 decimal places"),
  billingType: z.enum(["ONE_TIME", "MONTHLY_FEE", "REIMBURSEMENT_LIMIT"]).optional(),
});

const purchaseOrderBaseSchema = z.object({
  poNumber: z.string().min(1, "PO Number is required"),
  projectName: safeTextField(120).optional(),
  poTitles: z.array(safeTextField(200)).optional(),
  projectStatus: z.enum(["ACTIVE", "COMPLETED", "CANCELLED"]).optional(),
  accountId: z.string().uuid("Account is required"),
  employeeIds: z.array(z.string().uuid("Invalid employee"))
    .min(1, "At least one employee is required"),
  poDate: z.string().min(1, "PO Date is required"),
  validFrom: z.string().min(1, "Start date is required"),
  validTo: z.string().min(1, "End date is required"),
  totalAmount: z.number({ invalid_type_error: "Total amount must be a number" })
    .nonnegative("Total amount cannot be negative")
    .refine(decimalTwoPlaces, "Max 2 decimal places")
    .optional(),
  serviceType: z.enum(["GOODS", "SERVICES", "TRAVEL"], {
    required_error: "Service type is required",
    invalid_type_error: "Invalid service type",
  }),

  reimbursementLimit: z.number({ invalid_type_error: "Reimbursement limit must be a number" })
    .nonnegative("Reimbursement limit cannot be negative")
    .refine(decimalTwoPlaces, "Max 2 decimal places")
    .optional(),
  isActive: z.boolean().optional(),
  reportingManager: safeTextField(200).optional(),
  remarks: safeTextField(1000).optional(),
  items: z.array(poItemSchema).min(1, "At least one PO item is required"),
});

export const purchaseOrderSchema = purchaseOrderBaseSchema.extend({
  status: z.enum(["ORIGINAL", "AMENDED_ACTIVE"]).optional(),
}).superRefine((val, ctx) => {
  const start = new Date(val.validFrom);
  const end = new Date(val.validTo);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["validFrom"], message: "Invalid service period dates" });
    return;
  }
  if (end < start) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["validTo"], message: "End date cannot be before start date" });
  }
  if ((val.items || []).some((i) => i.billingType === "REIMBURSEMENT_LIMIT")) {
    if (val.reimbursementLimit == null || Number(val.reimbursementLimit) <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reimbursementLimit"], message: "Reimbursement limit must be greater than 0" });
    }
  }
});

const purchaseOrderUpdateBase = purchaseOrderBaseSchema.partial().extend({
  items: z.array(poItemSchema).min(1).optional(),
  employeeIds: z.array(z.string().uuid()).min(1).optional(),
  reportingManager: safeTextField(200).optional(),
});

export const purchaseOrderUpdateSchema = purchaseOrderUpdateBase.superRefine((val, ctx) => {
  if (val.validFrom && val.validTo) {
    const start = new Date(val.validFrom);
    const end = new Date(val.validTo);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["validFrom"], message: "Invalid service period dates" });
      return;
    }
    if (end < start) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["validTo"], message: "End date cannot be before start date" });
    }
  }
  if ((val.items || []).some((i) => i.billingType === "REIMBURSEMENT_LIMIT")) {
    if (val.reimbursementLimit == null || Number(val.reimbursementLimit) <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reimbursementLimit"], message: "Reimbursement limit must be greater than 0" });
    }
  }
});

export const purchaseOrderAmendmentSchema = purchaseOrderUpdateBase.extend({
  amendmentStartDate: z.string().min(1),
  newApprovedAmount: moneyField.optional(),
  reason: safeTextField(500).optional(),
}).superRefine((val, ctx) => {
  const start = new Date(val.amendmentStartDate);
  if (Number.isNaN(start.getTime())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["amendmentStartDate"], message: "Invalid amendment start date" });
  }
});
