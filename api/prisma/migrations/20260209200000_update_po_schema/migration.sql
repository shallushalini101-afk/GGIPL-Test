-- Update POStatus enum (replace type to remove deprecated values)
ALTER TYPE "POStatus" RENAME TO "POStatus_old";
CREATE TYPE "POStatus" AS ENUM ('DRAFT', 'APPROVED', 'PARTIALLY_INVOICED', 'FULLY_INVOICED', 'SUPERSEDED', 'AMENDED_ACTIVE');

ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "PurchaseOrder"
  ALTER COLUMN "status" TYPE "POStatus"
  USING (
    CASE
      WHEN "status"::text = 'ACTIVE' THEN 'APPROVED'
      WHEN "status"::text = 'CLOSED' THEN 'FULLY_INVOICED'
      WHEN "status"::text = 'SUBMITTED' THEN 'DRAFT'
      ELSE "status"::text
    END
  )::"POStatus";
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" SET DEFAULT 'DRAFT';
DROP TYPE "POStatus_old";

-- Add new fields (nullable first)
ALTER TABLE "PurchaseOrder"
  ADD COLUMN IF NOT EXISTS "validFrom" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "validTo" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "totalAmount" DECIMAL(12,2);

-- Backfill from legacy columns
UPDATE "PurchaseOrder"
SET "validFrom" = COALESCE("startDate", "poDate"),
    "validTo" = COALESCE("endDate", "validTill", "poDate");

UPDATE "PurchaseOrder"
SET "totalAmount" = COALESCE((
  SELECT SUM("total") FROM "POItem" WHERE "POItem"."poId" = "PurchaseOrder"."id"
), 0);

-- Enforce not null
ALTER TABLE "PurchaseOrder"
  ALTER COLUMN "validFrom" SET NOT NULL,
  ALTER COLUMN "validTo" SET NOT NULL,
  ALTER COLUMN "totalAmount" SET NOT NULL;

-- Drop legacy columns
ALTER TABLE "PurchaseOrder"
  DROP COLUMN IF EXISTS "startDate",
  DROP COLUMN IF EXISTS "endDate",
  DROP COLUMN IF EXISTS "validTill";
