import { z } from "zod";

const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/;
const PHONE_REGEX = /^(\+91[- ]?)?[6-9][0-9]{9}$/;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z
  .object({
    name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
    email: z.string().email(),
    password: z.string().min(6),
    confirmPassword: z.string().min(6),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const userSchema = z.object({
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
  email: z.string().email(),
  password: z.union([z.string().min(6), z.literal("")]).optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN"]),
  phone: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number").optional(),
  label: z.string().min(1).optional(),
});

export const employeeSchema = z.object({
  employeeCode: z.string().min(1),
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
  department: z.string().min(1),
  contact: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number"),
  address: z.string().min(1),
  email: z.string().email(),
  bankName: z.string().min(1),
  ifscCode: z.string().min(1),
  accountNumber: z.string().min(6),
  branchName: z.string().min(1),
  dateOfBirth: z.string().min(1),
  aadharNumber: z.string().length(12),
  panNumber: z.string().min(1),
  pfAccountNumber: z.string().optional(),
  uanNumber: z.string().length(12),
  esiNumber: z.string().optional(),
});

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

const INDIA_STATES = [
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "West Bengal",
  "Andaman and Nicobar Islands",
  "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi",
  "Jammu and Kashmir",
  "Ladakh",
  "Lakshadweep",
  "Puducherry",
];

export const companySettingsSchema = z.object({
  companyName: z.string().min(1),
  legalName: z.string().min(1),
  address: z.string().min(1),
  state: z.enum(INDIA_STATES as [string, ...string[]]),
  country: z.literal("India"),
  pincode: z.string().min(1),
  phone: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number"),
  email: z.string().email(),
  pan: z.string().regex(PAN_REGEX, "Invalid PAN"),
  gstin: z.string().regex(GSTIN_REGEX, "Invalid GSTIN"),
  invoiceFooterNotes: z.string().min(1),
  logoUrl: z.string().url().optional().nullable().or(z.literal("")),
});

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
