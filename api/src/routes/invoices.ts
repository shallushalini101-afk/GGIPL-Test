import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { invoiceSchema, invoiceUpdateSchema, travelInvoiceItemSchema } from "../validators/invoices";
import {
  addInvoiceTravelItem,
  cancelIrn,
  createInvoice,
  deleteInvoiceTravelItem,
  deleteInvoice,
  downloadInvoicePdf,
  regenerateInvoicePdf,
  getInvoice,
  listInvoices,
  updateInvoice,
  updateInvoiceTravelItem,
  submitInvoice,
} from "../controllers/invoiceController";
import { cancelInvoiceIrn, submitInvoiceIrn } from "../controllers/invoiceIrnController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listInvoices));
router.post("/", validateBody(invoiceSchema), asyncHandler(createInvoice));
router.get("/:id", asyncHandler(getInvoice));
router.post("/:id/travel-items", validateBody(travelInvoiceItemSchema), asyncHandler(addInvoiceTravelItem));
router.put("/:id/travel-items/:itemId", validateBody(travelInvoiceItemSchema), asyncHandler(updateInvoiceTravelItem));
router.delete("/:id/travel-items/:itemId", asyncHandler(deleteInvoiceTravelItem));
router.put("/:id", validateBody(invoiceUpdateSchema), asyncHandler(updateInvoice));
router.post("/:id/submit", asyncHandler(submitInvoice));
router.post("/:id/irn/cancel", asyncHandler(cancelIrn));
router.post("/:id/cancel", asyncHandler(cancelIrn));
router.get("/:id/regenerate-pdf", asyncHandler(regenerateInvoicePdf));
router.get("/:id/pdf", asyncHandler(downloadInvoicePdf));
router.delete("/:id", asyncHandler(deleteInvoice));
router.post("/:id/submit-irn", asyncHandler(submitInvoiceIrn));
router.post("/:id/cancel-irn", asyncHandler(cancelInvoiceIrn));

export default router;
