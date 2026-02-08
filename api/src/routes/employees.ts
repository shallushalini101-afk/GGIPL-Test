import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { employeeSchema, employeeUpdateSchema } from "../validators/employees";
import { createEmployee, deleteEmployee, listEmployees, updateEmployee } from "../controllers/employeeController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listEmployees));
router.post("/", validateBody(employeeSchema), asyncHandler(createEmployee));
router.put("/:id", validateBody(employeeUpdateSchema), asyncHandler(updateEmployee));
router.delete("/:id", asyncHandler(deleteEmployee));

export default router;
