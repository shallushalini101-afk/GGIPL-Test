import { z } from "zod";

const NAME_ALLOWED_REGEX = /^[A-Za-z.& ]+$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_REGEX = /^[0-9]{10,11}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE_REGEX = /^[1-9][0-9]{5}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const AADHAAR_REGEX = /^[0-9]{12}$/;
const BANK_ACCOUNT_REGEX = /^[0-9]{9,18}$/;

const strip = (val: unknown) => (typeof val === "string" ? val.trim() : val);
const stripLower = (val: unknown) => (typeof val === "string" ? val.trim().toLowerCase() : val);
const stripUpper = (val: unknown) => (typeof val === "string" ? val.trim().toUpperCase() : val);

const normalizePhone = (val: unknown) => {
  if (typeof val !== "string") return val;
  // Remove all non-digit characters (spaces, hyphens, etc.)
  const digits = val.replace(/\D/g, "");
  // Remove country code if present
  if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
  // Remove leading 0 for STD codes (keep 10 digits for landlines)
  if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
  return digits;
};

const normalizePhoneArray = (val: unknown) => {
  let phones: string[];
  if (Array.isArray(val)) {
    phones = val.map(p => String(p).trim()).filter(p => p.length > 0);
  } else if (typeof val === "string") {
    phones = val.split(",").map(p => p.trim()).filter(p => p.length > 0);
  } else {
    return [];
  }

  const normalized = phones.map(phone => {
    const digits = phone.replace(/\D/g, "");
    if (digits.length === 12 && digits.startsWith("91")) return digits.slice(2);
    if (digits.length === 11 && digits.startsWith("0")) return digits.slice(1);
    return digits;
  });

  return normalized;
};

const disallowConsecutiveSpaces = (value: string) => !/\s{2,}/.test(value);
const disallowHtml = (value: string) => !/[<>]/.test(value);

export const nameField = z
  .preprocess(strip, z.string().min(2).max(100).regex(NAME_ALLOWED_REGEX, "Only alphabets, space, dot, and & allowed"))
  .refine(disallowConsecutiveSpaces, "Consecutive spaces are not allowed");

export const emailField = z
  .preprocess(stripLower, z.string().max(150).regex(EMAIL_REGEX, "Invalid email address"));

export const phoneField = z
  .preprocess(normalizePhoneArray, z.array(z.string().regex(PHONE_REGEX, "Each phone must be 10-11 digits")));

export const panField = z
  .preprocess(stripUpper, z.string().regex(PAN_REGEX, "Invalid PAN"));

export const gstinField = z
  .preprocess(stripUpper, z.string().length(15).regex(GSTIN_REGEX, "Invalid GSTIN"));

export const pincodeField = z
  .preprocess(strip, z.string().regex(PINCODE_REGEX, "Invalid PIN code"));

export const ifscField = z
  .preprocess(stripUpper, z.string().regex(IFSC_REGEX, "Invalid IFSC"));

export const aadhaarField = z
  .preprocess(strip, z.string().regex(AADHAAR_REGEX, "Aadhaar must be 12 digits"));

export const bankAccountField = z
  .preprocess(strip, z.string().regex(BANK_ACCOUNT_REGEX, "Account number must be 9-18 digits"));

export const safeTextField = (max = 500) =>
  z.preprocess(strip, z.string().max(max).refine(disallowHtml, "HTML/Script content is not allowed"));

const coerceNumberInput = (val: unknown) => {
  if (typeof val === "number") return val;
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return undefined;
    const normalized = trimmed.replace(/,/g, "");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? parsed : val;
  }
  return val;
};

const hasMaxTwoDecimals = (value: number) => Number(value.toFixed(2)) === value;

export const moneyField = z.preprocess(
  coerceNumberInput,
  z.number().nonnegative().refine(hasMaxTwoDecimals, "Max 2 decimal places")
);

export const positiveMoneyField = z.preprocess(
  coerceNumberInput,
  z.number().positive().refine(hasMaxTwoDecimals, "Max 2 decimal places")
);
