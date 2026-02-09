import { z } from "zod";
import { emailField, phoneField, safeTextField } from "./common";

const STATE_CODE_REGEX = /^[0-9]{2}$/;

export const invoiceSettingsSchema = z.object({
  gstRange: safeTextField(100),
  gstDivision: safeTextField(100),
  gstCommissionerate: safeTextField(100),
  defaultCgstRate: z.number().nonnegative(),
  defaultSgstRate: z.number().nonnegative(),
  defaultIgstRate: z.number().nonnegative(),
  taxCalculationMode: z.enum(["TAX_EXCLUSIVE", "TAX_INCLUSIVE"]),
  invoiceCity: safeTextField(100),
  invoiceStateCode: z.string().regex(STATE_CODE_REGEX, "State code must be 2 digits"),
  invoicePhone: phoneField,
  invoiceEmail: emailField,
});
