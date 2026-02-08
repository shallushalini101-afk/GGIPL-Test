import { z } from "zod";

const STATE_CODE_REGEX = /^[0-9]{2}$/;

export const invoiceSettingsSchema = z.object({
  gstRange: z.string().min(1),
  gstDivision: z.string().min(1),
  gstCommissionerate: z.string().min(1),
  defaultCgstRate: z.number().nonnegative(),
  defaultSgstRate: z.number().nonnegative(),
  defaultIgstRate: z.number().nonnegative(),
  taxCalculationMode: z.enum(["TAX_EXCLUSIVE", "TAX_INCLUSIVE"]),
  invoiceCity: z.string().min(1),
  invoiceStateCode: z.string().regex(STATE_CODE_REGEX, "State code must be 2 digits"),
  invoicePhone: z.string().min(1),
  invoiceEmail: z.string().email(),
});
