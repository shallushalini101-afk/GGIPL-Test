import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { creditNoteSchema, creditNoteUpdateSchema } from "../validators/creditNotes";
import {
  cancelCreditNoteIrn,
  createCreditNoteHandler,
  deleteCreditNote,
  downloadCreditNotePdf,
  downloadCreditNoteExcel,
  getCreditNote,
  issueCreditNote,
  listCreditNotes,
  updateCreditNote,
} from "../controllers/creditNoteController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listCreditNotes));
router.post("/", validateBody(creditNoteSchema), asyncHandler(createCreditNoteHandler));
router.get("/:id", asyncHandler(getCreditNote));
router.put("/:id", validateBody(creditNoteUpdateSchema), asyncHandler(updateCreditNote));
router.post("/:id/submit-irn", asyncHandler(issueCreditNote));
router.post("/:id/issue", asyncHandler(issueCreditNote));
router.post("/:id/cancel-irn", asyncHandler(cancelCreditNoteIrn));
router.post("/:id/cancel", asyncHandler(cancelCreditNoteIrn));
router.get("/:id/pdf", asyncHandler(downloadCreditNotePdf));
router.get("/:id/excel", asyncHandler(downloadCreditNoteExcel));
router.delete("/:id", asyncHandler(deleteCreditNote));

export default router;
