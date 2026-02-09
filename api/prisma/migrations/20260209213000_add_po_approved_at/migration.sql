-- Add approvedAt to PurchaseOrder
ALTER TABLE "PurchaseOrder"
  ADD COLUMN IF NOT EXISTS "approvedAt" TIMESTAMP(3);
