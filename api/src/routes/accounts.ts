import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { accountSchema, accountUpdateSchema } from "../validators/accounts";
import { asyncHandler } from "../utils/asyncHandler";
import { createAccount, deleteAccount, listAccounts, updateAccount } from "../controllers/accountController";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listAccounts));
router.post("/", validateBody(accountSchema), asyncHandler(createAccount));
router.put("/:id", validateBody(accountUpdateSchema), asyncHandler(updateAccount));
router.delete("/:id", asyncHandler(deleteAccount));

export default router;
