import dotenv from "dotenv";

dotenv.config();

export const env = {
  PORT: process.env.PORT ? Number(process.env.PORT) : 4000,
  JWT_SECRET: process.env.JWT_SECRET || "change-me",
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "8h",
  CORS_ORIGIN: process.env.CORS_ORIGIN || "http://localhost:3000",
  DEBIT_NOTE_YEARLY_LIMIT: process.env.DEBIT_NOTE_YEARLY_LIMIT ? Number(process.env.DEBIT_NOTE_YEARLY_LIMIT) : 5,
  IRN_MODE: process.env.IRN_MODE || "MOCK",
};
