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
  employeeCode: z.string().min(1),
  name: nameField,
  department: safeTextField(100),
  contact: phoneField,
  address: safeTextField(500),
  email: emailField,
  bankName: nameField,
  ifscCode: ifscField,
  accountNumber: bankAccountField,
  branchName: nameField,
  dateOfBirth: z.string().min(1),
  aadharNumber: aadhaarField,
  panNumber: panField,
  pfAccountNumber: z.string().min(1).optional().or(z.literal("")),
  uanNumber: z.string().regex(UAN_REGEX, "UAN must be 12 digits"),
  esiNumber: z.string().min(1).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});

export const employeeUpdateSchema = employeeSchema.partial();
