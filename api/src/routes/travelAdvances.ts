import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { asyncHandler } from "../utils/asyncHandler";
import { createTravelAdvance, deleteTravelAdvance, listTravelAdvances, updateTravelAdvance } from "../controllers/travelAdvanceController";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listTravelAdvances));
router.post("/", asyncHandler(createTravelAdvance));
router.put("/:id", asyncHandler(updateTravelAdvance));
router.delete("/:id", asyncHandler(deleteTravelAdvance));

export default router;
