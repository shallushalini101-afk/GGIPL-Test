import { z } from "zod";
import { emailField, gstinField, nameField, panField, phoneField, pincodeField, safeTextField } from "./common";

import { GST_STATE_CODES } from "../utils/indiaStates";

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
  invoiceFooterNotes: safeTextField(500).optional().or(z.literal("")),

});
