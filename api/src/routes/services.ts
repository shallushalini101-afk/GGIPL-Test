import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { serviceSchema, serviceUpdateSchema } from "../validators/services";
import { asyncHandler } from "../utils/asyncHandler";
import { createService, deleteService, listServices, updateService } from "../controllers/serviceController";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listServices));
router.post("/", validateBody(serviceSchema), asyncHandler(createService));
router.put("/:id", validateBody(serviceUpdateSchema), asyncHandler(updateService));
router.delete("/:id", asyncHandler(deleteService));

export default router;
