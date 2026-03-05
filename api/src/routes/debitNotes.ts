import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { debitNoteSchema, debitNoteUpdateSchema } from "../validators/debitNotes";
import {
    createDebitNoteHandler,
    cancelDebitNote,
    downloadDebitNotePdf,
    downloadDebitNoteExcel,
    deleteDebitNote,
    getDebitNote,
    issueDebitNote,
    listDebitNotes,
    updateDebitNote,
} from "../controllers/debitNoteController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listDebitNotes));
router.post("/", validateBody(debitNoteSchema), asyncHandler(createDebitNoteHandler));
router.get("/:id", asyncHandler(getDebitNote));
router.put("/:id", validateBody(debitNoteUpdateSchema), asyncHandler(updateDebitNote));
router.post("/:id/submit-irn", asyncHandler(issueDebitNote));
router.post("/:id/issue", asyncHandler(issueDebitNote));
router.post("/:id/cancel-irn", asyncHandler(cancelDebitNote));
router.post("/:id/cancel", asyncHandler(cancelDebitNote));
router.get("/:id/pdf", asyncHandler(downloadDebitNotePdf));
router.get("/:id/excel", asyncHandler(downloadDebitNoteExcel));
router.delete("/:id", asyncHandler(deleteDebitNote));

export default router;
