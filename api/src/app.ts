import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import authRoutes from "./routes/auth";
import userRoutes from "./routes/users";
import employeeRoutes from "./routes/employees";
import companyRoutes from "./routes/companySettings";
import poRoutes from "./routes/purchaseOrders";
import invoiceRoutes from "./routes/invoices";
import creditNoteRoutes from "./routes/creditNotes";
import debitNoteRoutes from "./routes/debitNotes";
import travelRoutes from "./routes/travelInvoices";
import travelAdvanceRoutes from "./routes/travelAdvances";
import auditRoutes from "./routes/auditLogs";
import searchRoutes from "./routes/search";
import invoiceSettingsRoutes from "./routes/invoiceSettings";
import serviceRoutes from "./routes/services";
import accountRoutes from "./routes/accounts";
import travelDashboardRoutes from "./routes/travelDashboard";
import ledgerRoutes from "./routes/ledger";
import reportRoutes from "./routes/reports";
import employeeDashboardRoutes from "./routes/employeeDashboard";
import { errorMiddleware } from "./middleware/error";

export function createApp() {
  const app = express();
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "2mb" }));
  app.use(cookieParser());

  app.get("/health", (_req, res) => res.json({ status: "ok" }));

  app.use("/api/auth", authRoutes);
  app.use("/api/users", userRoutes);
  app.use("/api/employees", employeeRoutes);
  app.use("/api/company-settings", companyRoutes);
  app.use("/api/purchase-orders", poRoutes);
  app.use("/api/invoices", invoiceRoutes);
  app.use("/api/credit-notes", creditNoteRoutes);
  app.use("/api/debit-notes", debitNoteRoutes);
  app.use("/api/invoice-settings", invoiceSettingsRoutes);
  app.use("/api/travel-invoices", travelRoutes);
  app.use("/api/travel-advances", travelAdvanceRoutes);
  app.use("/api/audit-logs", auditRoutes);
  app.use("/api/search", searchRoutes);
  app.use("/api/services", serviceRoutes);
  app.use("/api/accounts", accountRoutes);
  app.use("/api/travel-dashboard", travelDashboardRoutes);
  app.use("/api/ledger", ledgerRoutes);
  app.use("/api/reports", reportRoutes);
  app.use("/api/employee-dashboard", employeeDashboardRoutes);

  app.use(errorMiddleware);
  return app;
}
