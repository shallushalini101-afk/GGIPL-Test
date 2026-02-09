import { z } from "zod";
import { emailField, nameField } from "./common";

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(6),
});

export const registerSchema = z.object({
  name: nameField,
  email: emailField,
  password: z.string().min(6),
});

export const profileUpdateSchema = z.object({
  name: nameField.optional(),
  email: emailField.optional(),
  password: z.string().min(6).optional(),
});
