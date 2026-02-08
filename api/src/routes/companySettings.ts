import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { companySettingsSchema } from "../validators/companySettings";
import { getCompanySettings, updateCompanySettings } from "../controllers/companySettingsController";
import { asyncHandler } from "../utils/asyncHandler";
import { forbidMutation } from "../middleware/forbidMutation";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(getCompanySettings));
router.put("/", validateBody(companySettingsSchema), asyncHandler(updateCompanySettings));
router.delete("/", forbidMutation);

export default router;
