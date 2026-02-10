import { z } from "zod";
import { emailField, nameField, phoneField } from "./common";

export const createUserSchema = z.object({
  name: nameField,
  email: emailField,
  password: z.string().min(6),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]),
  phone: phoneField.optional(),
  label: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  name: nameField.optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "USER"]).optional(),
  phone: phoneField.optional().or(z.literal("")),
  label: z.string().min(1).optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional().or(z.literal("")),
});
