import { Router } from "express";
import { authMiddleware } from "../middleware/auth";
import { requireRole } from "../middleware/rbac";
import { validateBody } from "../middleware/validate";
import { purchaseOrderAmendmentSchema, purchaseOrderSchema, purchaseOrderUpdateSchema } from "../validators/purchaseOrders";
import { approvePurchaseOrderHandler, createPurchaseOrder, createPurchaseOrderAmendment, deletePurchaseOrder, getPurchaseOrder, getPurchaseOrderAmendments, getPurchaseOrderItems, listPurchaseOrders, updatePurchaseOrder } from "../controllers/purchaseOrderController";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.use(authMiddleware);
router.use(requireRole(["SUPER_ADMIN", "ADMIN"]));

router.get("/", asyncHandler(listPurchaseOrders));
router.get("/:id/items", asyncHandler(getPurchaseOrderItems));
router.get("/:id/amendments", asyncHandler(getPurchaseOrderAmendments));
router.get("/:id", asyncHandler(getPurchaseOrder));
router.post("/:id/amend", validateBody(purchaseOrderAmendmentSchema), asyncHandler(createPurchaseOrderAmendment));
router.post("/:id/approve", asyncHandler(approvePurchaseOrderHandler));
router.post("/", validateBody(purchaseOrderSchema), asyncHandler(createPurchaseOrder));
router.put("/:id", validateBody(purchaseOrderUpdateSchema), asyncHandler(updatePurchaseOrder));
router.delete("/:id", asyncHandler(deletePurchaseOrder));

export default router;
