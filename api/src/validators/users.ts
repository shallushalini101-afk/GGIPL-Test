import { z } from "zod";

const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/;
const PHONE_REGEX = /^(\+91[- ]?)?[6-9][0-9]{9}$/;

export const createUserSchema = z.object({
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
  email: z.string().email(),
  password: z.string().min(6),
  role: z.enum(["SUPER_ADMIN", "ADMIN"]),
  phone: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number").optional(),
  label: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = z.object({
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters").optional(),
  role: z.enum(["SUPER_ADMIN", "ADMIN"]).optional(),
  phone: z.string().regex(PHONE_REGEX, "Phone must be a valid Indian number").optional(),
  label: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).optional(),
});
