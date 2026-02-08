import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { createUserSchema, updateUserSchema } from "../validators/users";
import { createUser, deleteUser, listUsers, updateUser } from "../controllers/userController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listUsers));
router.post("/", validateBody(createUserSchema), asyncHandler(createUser));
router.put("/:id", validateBody(updateUserSchema), asyncHandler(updateUser));
router.delete("/:id", asyncHandler(deleteUser));

export default router;
