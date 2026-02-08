import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { listAuditLogs } from "../controllers/auditLogController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listAuditLogs));

export default router;
