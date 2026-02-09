import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { asyncHandler } from "../utils/asyncHandler";
import { createTravelAdvance, listTravelAdvances } from "../controllers/travelAdvanceController";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listTravelAdvances));
router.post("/", asyncHandler(createTravelAdvance));

export default router;
