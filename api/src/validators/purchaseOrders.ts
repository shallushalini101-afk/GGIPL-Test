import { z } from "zod";
import { moneyField, positiveMoneyField, safeTextField } from "./common";

export const poItemSchema = z.object({
  serviceId: z.string().uuid(),
  description: safeTextField(500),
  quantity: z.number().int().positive(),
  unitPrice: moneyField,
  total: positiveMoneyField,
  hsnSac: z.string().min(1),
  gstRate: moneyField,
});

const purchaseOrderBaseSchema = z.object({
  poNumber: z.string().min(1),
  accountId: z.string().uuid(),
  employeeIds: z.array(z.string().uuid()).min(1),
  poDate: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  status: z.enum(["DRAFT", "SUBMITTED", "APPROVED", "ACTIVE", "CLOSED"]).optional(),
  serviceType: z.enum(["GOODS", "SERVICES", "TRAVEL"]),
  billingType: z.enum(["ONE_TIME", "MONTHLY_FEE", "REIMBURSEMENT_LIMIT"]).optional(),
  reimbursementLimit: moneyField.optional(),
  isActive: z.boolean().optional(),
  items: z.array(poItemSchema).min(1),
});

export const purchaseOrderSchema = purchaseOrderBaseSchema.superRefine((val, ctx) => {
  const start = new Date(val.startDate);
  const end = new Date(val.endDate);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startDate"], message: "Invalid service period dates" });
    return;
  }
  if (end < start) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date cannot be before start date" });
  }
  if (val.billingType === "REIMBURSEMENT_LIMIT") {
    if (val.reimbursementLimit == null || Number(val.reimbursementLimit) <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reimbursementLimit"], message: "Reimbursement limit must be greater than 0" });
    }
  }
});

export const purchaseOrderUpdateSchema = purchaseOrderBaseSchema.partial().extend({
  items: z.array(poItemSchema).min(1).optional(),
  employeeIds: z.array(z.string().uuid()).min(1).optional(),
}).superRefine((val, ctx) => {
  if (val.startDate && val.endDate) {
    const start = new Date(val.startDate);
    const end = new Date(val.endDate);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["startDate"], message: "Invalid service period dates" });
      return;
    }
    if (end < start) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["endDate"], message: "End date cannot be before start date" });
    }
  }
  if (val.billingType === "REIMBURSEMENT_LIMIT") {
    if (val.reimbursementLimit == null || Number(val.reimbursementLimit) <= 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["reimbursementLimit"], message: "Reimbursement limit must be greater than 0" });
    }
  }
});
