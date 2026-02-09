-- Extend POStatus enum
ALTER TYPE "POStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_INVOICED';
ALTER TYPE "POStatus" ADD VALUE IF NOT EXISTS 'FULLY_INVOICED';
ALTER TYPE "POStatus" ADD VALUE IF NOT EXISTS 'AMENDED_ACTIVE';
ALTER TYPE "POStatus" ADD VALUE IF NOT EXISTS 'SUPERSEDED';

-- Add amendment metadata to PurchaseOrder
ALTER TABLE "PurchaseOrder"
  ADD COLUMN IF NOT EXISTS "parentPoId" UUID,
  ADD COLUMN IF NOT EXISTS "supersededByPoId" UUID,
  ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT,
  ADD COLUMN IF NOT EXISTS "cancellationEffectiveAt" TIMESTAMP(3);

-- Indexes for amendment links
CREATE INDEX IF NOT EXISTS "idx_po_parent" ON "PurchaseOrder"("parentPoId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_supersededByPoId_idx" ON "PurchaseOrder"("supersededByPoId");

-- Backfill (safe defaults)
UPDATE "PurchaseOrder" SET "parentPoId" = NULL WHERE "parentPoId" IS NOT NULL;
