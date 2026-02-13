import { z } from "zod";
import { emailField, phoneField, pincodeField, safeTextField } from "./common";

const STATE_CODE_REGEX = /^[0-9]{2}$/;

export const invoiceSettingsSchema = z.object({
  gstRange: safeTextField(100),
  gstDivision: safeTextField(100),
  gstCommissionerate: safeTextField(100),
  defaultCgstRate: z.number().nonnegative(),
  defaultSgstRate: z.number().nonnegative(),
  defaultIgstRate: z.number().nonnegative(),
  taxCalculationMode: z.enum(["TAX_EXCLUSIVE", "TAX_INCLUSIVE"]),
  invoicePhone: phoneField,
  invoiceEmail: emailField,
  address: safeTextField(500),
  city: safeTextField(100),
  state: safeTextField(100),
  pincode: pincodeField,
  country: z.literal("India"),
});
