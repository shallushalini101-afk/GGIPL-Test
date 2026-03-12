import { z } from "zod";

const NAME_ALLOWED_REGEX = /^[A-Za-z.& ]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[6-9][0-9]{9}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const AADHAAR_REGEX = /^[0-9]{12}$/;
const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const UAN_REGEX = /^[0-9]{12}$/;

const disallowConsecutiveSpaces = (value: string) => !/\s{2,}/.test(value);
const disallowHtml = (value: string) => !/[<>]/.test(value);

const nameField = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(NAME_ALLOWED_REGEX, "Only alphabets, space, dot, and & allowed")
  .refine(disallowConsecutiveSpaces, "Consecutive spaces are not allowed");

const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(150)
  .regex(EMAIL_REGEX, "Invalid email address");

const normalizePhone = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const parsePhoneList = (value: string) =>
  String(value || "")
    .split(",")
    .map((part) => normalizePhone(part.trim()))
    .filter((part) => part.length > 0);

const phoneField = z
  .string()
  .trim()
  .refine(
    (value) => {
      const phones = parsePhoneList(value);
      return phones.length > 0 && phones.every((phone) => PHONE_REGEX.test(phone));
    },
    "Each phone must be a valid 10-digit Indian number"
  );
const panField = z.string().trim().toUpperCase().regex(PAN_REGEX, "Invalid PAN");
const gstinField = z.string().trim().toUpperCase().length(15).regex(GSTIN_REGEX, "Invalid GSTIN");
const ifscField = z.string().trim().toUpperCase().regex(IFSC_REGEX, "Invalid IFSC");
const aadhaarField = z.string().trim().regex(AADHAAR_REGEX, "Aadhaar must be 12 digits");
const bankAccountField = z.string().trim().regex(BANK_ACCOUNT_REGEX, "Account number must be 9-18 digits");
const pincodeField = z.string().trim().regex(PINCODE_REGEX, "Invalid PIN code");
const safeTextField = (max = 500) => z.string().trim().max(max).refine(disallowHtml, "HTML/Script content is not allowed");

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(6),
});

export const registerSchema = z
  .object({
    name: nameField,
    email: emailField,
    password: z.string().min(6),
    confirmPassword: z.string().min(6),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

export const userSchema = z.object({
  name: nameField,
  email: emailField,
  password: z.union([z.string().min(6), z.literal("")]).optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
  phone: phoneField,
  label: z.string().min(1).optional().or(z.literal("")),
});

export const employeeSchema = z.object({
  name: nameField,
  contact: z.string().trim().optional().or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  email: z.union([emailField, z.literal("")]).optional(),
  bankName: nameField,
  ifscCode: ifscField,
  accountNumber: bankAccountField,
  branchName: nameField,
  aadharNumber: z.union([aadhaarField, z.literal("")]).optional(),
  panNumber: z.union([panField, z.literal("")]).optional(),
  pfAccountNumber: z.string().trim().optional().or(z.literal("")),
  uanNumber: z.union([z.string().regex(UAN_REGEX, "UAN must be 12 digits"), z.literal("")]).optional(),
  esiNumber: z.string().trim().optional().or(z.literal("")),
  isActive: z.boolean().optional(),
});

import { GST_STATE_CODES } from "./indiaStates";

export const companySettingsSchema = z.object({
  companyName: nameField,
  address: safeTextField(500),
  state: z.enum(GST_STATE_CODES as [string, ...string[]]),
  country: z.literal("India"),
  pincode: pincodeField,
  phone: phoneField,
  email: emailField,
  pan: panField,
  gstin: gstinField,
});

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
  state: z.enum(GST_STATE_CODES as [string, ...string[]]),
  pincode: pincodeField,
  country: z.literal("India"),
});
