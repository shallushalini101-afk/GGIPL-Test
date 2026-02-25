import dotenv from "dotenv";

dotenv.config();

// Assemble DATABASE_URL if missing
if (!process.env.DATABASE_URL) {
  const { DB_USER, DB_PASSWORD, DB_HOST, DB_PORT, DB_NAME, DB_SSL } = process.env;
  if (DB_USER && DB_PASSWORD && DB_HOST && DB_PORT && DB_NAME) {
    process.env.DATABASE_URL = `postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}?sslmode=${DB_SSL || "prefer"}`;
  }
}

export const env = {
  PORT: process.env.PORT ? Number(process.env.PORT) : 5000,
  DATABASE_URL: process.env.DATABASE_URL,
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
