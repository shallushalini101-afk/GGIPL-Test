import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { asyncHandler } from "../utils/asyncHandler";
import { invoiceSettingsSchema } from "../validators/invoiceSettings";
import { getInvoiceSettings, updateInvoiceSettings } from "../controllers/invoiceSettingsController";

const router = Router();

router.use(authMiddleware);

router.get("/", requireRole(["SUPER_ADMIN", "ADMIN"]), asyncHandler(getInvoiceSettings));
router.put("/", requireRole(["SUPER_ADMIN"]), validateBody(invoiceSettingsSchema), asyncHandler(updateInvoiceSettings));

export default router;
