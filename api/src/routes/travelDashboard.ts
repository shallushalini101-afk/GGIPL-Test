import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { asyncHandler } from "../utils/asyncHandler";
import { travelDashboard } from "../controllers/travelDashboardController";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(travelDashboard));

export default router;
