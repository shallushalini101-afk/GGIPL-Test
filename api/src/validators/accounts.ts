import { z } from "zod";
import {
  emailField,
  gstinField,
  nameField,
  panField,
  phoneField,
  pincodeField,
  safeTextField,
} from "./common";

const INDIA_STATES: Array<{ name: string; code: string }> = [
  { name: "Andhra Pradesh", code: "28" },
  { name: "Arunachal Pradesh", code: "12" },
  { name: "Assam", code: "18" },
  { name: "Bihar", code: "10" },
  { name: "Chhattisgarh", code: "22" },
  { name: "Goa", code: "30" },
  { name: "Gujarat", code: "24" },
  { name: "Haryana", code: "06" },
  { name: "Himachal Pradesh", code: "02" },
  { name: "Jharkhand", code: "20" },
  { name: "Karnataka", code: "29" },
  { name: "Kerala", code: "32" },
  { name: "Madhya Pradesh", code: "23" },
  { name: "Maharashtra", code: "27" },
  { name: "Manipur", code: "14" },
  { name: "Meghalaya", code: "17" },
  { name: "Mizoram", code: "15" },
  { name: "Nagaland", code: "13" },
  { name: "Odisha", code: "21" },
  { name: "Punjab", code: "03" },
  { name: "Rajasthan", code: "08" },
  { name: "Sikkim", code: "11" },
  { name: "Tamil Nadu", code: "33" },
  { name: "Telangana", code: "36" },
  { name: "Tripura", code: "16" },
  { name: "Uttar Pradesh", code: "09" },
  { name: "Uttarakhand", code: "05" },
  { name: "West Bengal", code: "19" },
  { name: "Andaman and Nicobar Islands", code: "35" },
  { name: "Chandigarh", code: "04" },
  { name: "Dadra and Nagar Haveli and Daman and Diu", code: "26" },
  { name: "Delhi", code: "07" },
  { name: "Jammu and Kashmir", code: "01" },
  { name: "Ladakh", code: "38" },
  { name: "Lakshadweep", code: "31" },
  { name: "Puducherry", code: "34" },
];

const STATE_CODES = new Map(INDIA_STATES.map((s) => [s.name, s.code]));

const baseAccountSchema = z.object({
  companyName: nameField,
  pan: panField,
  gstNumber: gstinField,
  isActive: z.boolean().optional(),
  email: emailField.optional(),
  phoneNumber: phoneField.optional(),
  contactPerson: nameField.optional(),
  address: safeTextField(500).optional().or(z.literal("")),
  city: safeTextField(100).optional().or(z.literal("")),
  state: z.enum(INDIA_STATES.map((s) => s.name) as [string, ...string[]]).optional().or(z.literal("")),
  stateCode: z.string().length(2).optional().or(z.literal("")),
  pincode: pincodeField.optional().or(z.literal("")),
  gstJurisdiction: safeTextField(100).optional().or(z.literal("")),
  gstRange: safeTextField(100).optional().or(z.literal("")),
  gstDivision: safeTextField(100).optional().or(z.literal("")),
  gstCommissionerate: safeTextField(100).optional().or(z.literal("")),
});

export const accountSchema = baseAccountSchema.superRefine((data, ctx) => {
  if (data.state && data.stateCode) {
    const expected = STATE_CODES.get(data.state);
    if (expected && data.stateCode !== expected) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stateCode"],
        message: "State code does not match selected state",
      });
    }
  }
});

export const accountUpdateSchema = baseAccountSchema.partial().superRefine((data, ctx) => {
  if (data.state && data.stateCode) {
    const expected = STATE_CODES.get(data.state);
    if (expected && data.stateCode !== expected) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["stateCode"],
        message: "State code does not match selected state",
      });
    }
  }
});
