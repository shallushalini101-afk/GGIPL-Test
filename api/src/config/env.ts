import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: process.env.PORT ? Number(process.env.PORT) : 5000,
  JWT_SECRET: process.env.JWT_SECRET || "access-secret",
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || "refresh-secret",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "15m",
  REFRESH_TOKEN_TTL_SHORT: process.env.REFRESH_TOKEN_TTL_SHORT || "7d",
  REFRESH_TOKEN_TTL_LONG: process.env.REFRESH_TOKEN_TTL_LONG || "30d",
  COOKIE_SECURE: process.env.COOKIE_SECURE === "true",
  COOKIE_SAMESITE: (process.env.COOKIE_SAMESITE as "lax" | "strict" | "none") || "lax",
  COOKIE_NAME: process.env.COOKIE_NAME || "ggipl_rt",
  CORS_ORIGIN: process.env.CORS_ORIGIN || "http://localhost:3000",
  DEBIT_NOTE_YEARLY_LIMIT: process.env.DEBIT_NOTE_YEARLY_LIMIT ? Number(process.env.DEBIT_NOTE_YEARLY_LIMIT) : 5,
  IRN_MODE: process.env.IRN_MODE || "MOCK",
};
