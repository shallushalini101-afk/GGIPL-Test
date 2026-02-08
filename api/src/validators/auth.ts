import { z } from "zod";

const NAME_REGEX = /^[A-Za-z][A-Za-z .'-]*$/;

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const registerSchema = z.object({
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters"),
  email: z.string().email(),
  password: z.string().min(6),
});

export const profileUpdateSchema = z.object({
  name: z.string().min(1).regex(NAME_REGEX, "Name must not include numbers or special characters").optional(),
  email: z.string().email().optional(),
  password: z.string().min(6).optional(),
});
