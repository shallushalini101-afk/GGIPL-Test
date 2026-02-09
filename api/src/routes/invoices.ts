import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { invoiceSchema, invoiceUpdateSchema } from "../validators/invoices";
import {
  cancelIrn,
  createInvoice,
  deleteInvoice,
  downloadInvoicePdf,
  regenerateInvoicePdf,
  getInvoice,
  listInvoices,
  updateInvoice,
  submitInvoice,
} from "../controllers/invoiceController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listInvoices));
router.post("/", validateBody(invoiceSchema), asyncHandler(createInvoice));
router.get("/:id", asyncHandler(getInvoice));
router.put("/:id", validateBody(invoiceUpdateSchema), asyncHandler(updateInvoice));
router.post("/:id/submit", asyncHandler(submitInvoice));
router.post("/:id/irn/cancel", asyncHandler(cancelIrn));
router.post("/:id/cancel", asyncHandler(cancelIrn));
router.get("/:id/regenerate-pdf", asyncHandler(regenerateInvoicePdf));
router.get("/:id/pdf", asyncHandler(downloadInvoicePdf));
router.delete("/:id", asyncHandler(deleteInvoice));

export default router;
