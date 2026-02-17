import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";

export const poItemSchema = z.object({
  serviceId: z.string().uuid("Service is required"),
  description: safeTextField(500).refine((value) => String(value || "").trim().length > 0, "Item description is required"),
  quantity: positiveMoneyField,
  unitPrice: moneyField,
  total: positiveMoneyField,
  hsnSac: z.string().min(1, "HSN/SAC is required"),
  gstRate: moneyField,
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
  totalAmount: moneyField.optional(),
  serviceType: z.enum(["GOODS", "SERVICES", "TRAVEL"], {
    required_error: "Service type is required",
    invalid_type_error: "Invalid service type",
  }),

  reimbursementLimit: moneyField.optional(),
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
