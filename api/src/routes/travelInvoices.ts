import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { travelInvoiceSchema, travelInvoiceUpdateSchema } from "../validators/travelInvoices";
import { cancelTravelInvoice, createTravelInvoice, deleteTravelInvoice, downloadTravelInvoicePdf, downloadTravelInvoiceExcel, getTravelInvoice, issueTravelInvoice, listTravelInvoices, updateTravelInvoice } from "../controllers/travelInvoiceController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listTravelInvoices));
router.post("/", validateBody(travelInvoiceSchema), asyncHandler(createTravelInvoice));
router.get("/:id", asyncHandler(getTravelInvoice));
router.put("/:id", validateBody(travelInvoiceUpdateSchema), asyncHandler(updateTravelInvoice));
router.post("/:id/submit-irn", asyncHandler(issueTravelInvoice));
router.post("/:id/issue", asyncHandler(issueTravelInvoice));
router.post("/:id/cancel-irn", asyncHandler(cancelTravelInvoice));
router.post("/:id/cancel", asyncHandler(cancelTravelInvoice));
router.get("/:id/pdf", asyncHandler(downloadTravelInvoicePdf));
router.get("/:id/excel", asyncHandler(downloadTravelInvoiceExcel));
router.delete("/:id", asyncHandler(deleteTravelInvoice));

export default router;
