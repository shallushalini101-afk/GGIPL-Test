import { z } from "zod";

const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const AADHAR_REGEX = /^[0-9]{12}$/;
const UAN_REGEX = /^[0-9]{12}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/;
const PHONE_REGEX = /^(\+91[- ]?)?[6-9][0-9]{9}$/;

export const employeeSchema = z.object({
  employeeCode: z.string().min(1),
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
  department: z.string().min(1),
  contact: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number"),
  address: z.string().min(1),
  email: z.string().email(),
  bankName: z.string().min(1),
  ifscCode: z.string().regex(IFSC_REGEX, "Invalid IFSC"),
  accountNumber: z.string().min(6),
  branchName: z.string().min(1),
  dateOfBirth: z.string().min(1),
  aadharNumber: z.string().regex(AADHAR_REGEX, "Aadhar must be 12 digits"),
  panNumber: z.string().regex(PAN_REGEX, "Invalid PAN"),
  pfAccountNumber: z.string().min(1).optional(),
  uanNumber: z.string().regex(UAN_REGEX, "UAN must be 12 digits"),
  esiNumber: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

export const employeeUpdateSchema = employeeSchema.partial();
