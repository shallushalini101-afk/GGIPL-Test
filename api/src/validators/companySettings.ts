import { z } from "zod";

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[A-Z0-9]{1}Z[A-Z0-9]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const PHONE_REGEX = /^(\+91[- ]?)?[6-9][0-9]{9}$/;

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
