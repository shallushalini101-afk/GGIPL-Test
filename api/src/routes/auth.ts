import { Router } from "express";
import { login, logout, me, refresh, register, updateProfile } from "../controllers/authController";
import { validateBody } from "../middleware/validate";
import { loginSchema, profileUpdateSchema, registerSchema } from "../validators/auth";
import { authMiddleware } from "../middleware/auth";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.post("/login", validateBody(loginSchema), asyncHandler(login));
router.post("/register", validateBody(registerSchema), asyncHandler(register));
router.post("/refresh", asyncHandler(refresh));
router.post("/logout", asyncHandler(logout));
router.put("/profile", authMiddleware, validateBody(profileUpdateSchema), asyncHandler(updateProfile));
router.get("/me", authMiddleware, asyncHandler(me));

export default router;
