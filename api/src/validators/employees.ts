import { z } from "zod";
import {
  aadhaarField,
  bankAccountField,
  emailField,
  ifscField,
  nameField,
  panField,
  phoneField,
  safeTextField,
} from "./common";

const UAN_REGEX = /^[0-9]{12}$/;

export const employeeSchema = z.object({
  name: nameField,
  contact: phoneField.optional().or(z.array(z.string()).length(0)).or(z.literal(null)),
  address: safeTextField(500).optional().or(z.literal("")).or(z.literal(null)),
  email: emailField.optional().or(z.literal("")).or(z.literal(null)),
  bankName: nameField,
  ifscCode: ifscField,
  accountNumber: bankAccountField,
  branchName: nameField,
  aadharNumber: aadhaarField.optional().or(z.literal("")).or(z.literal(null)),
  panNumber: panField.optional().or(z.literal("")).or(z.literal(null)),
  pfAccountNumber: z.string().min(1).optional().or(z.literal("")).or(z.literal(null)),
  uanNumber: z.string().regex(UAN_REGEX, "UAN must be 12 digits").optional().or(z.literal("")).or(z.literal(null)),
  esiNumber: z.string().min(1).optional().or(z.literal("")).or(z.literal(null)),
  isActive: z.boolean().optional(),
});

export const employeeUpdateSchema = employeeSchema.partial();
