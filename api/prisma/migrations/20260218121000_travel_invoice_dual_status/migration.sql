DO $$
BEGIN
  CREATE TYPE "InvoiceInternalStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'PAID', 'REJECTED', 'CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  CREATE TYPE "TravelInvoiceIrnStatus" AS ENUM ('DRAFT', 'IRN_GENERATED', 'IRN_CANCELLED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "TravelInvoice"
  ADD COLUMN IF NOT EXISTS "internalStatus" "InvoiceInternalStatus" NOT NULL DEFAULT 'DRAFT',
  ADD COLUMN IF NOT EXISTS "irnStatus" "TravelInvoiceIrnStatus" NOT NULL DEFAULT 'DRAFT';

-- Base mapping from legacy single status field.
UPDATE "TravelInvoice"
SET
  "internalStatus" = CASE "status"
    WHEN 'DRAFT' THEN 'DRAFT'::"InvoiceInternalStatus"
    WHEN 'SUBMITTED' THEN 'SUBMITTED'::"InvoiceInternalStatus"
    WHEN 'PAID' THEN 'PAID'::"InvoiceInternalStatus"
    WHEN 'REJECTED' THEN 'REJECTED'::"InvoiceInternalStatus"
    WHEN 'CANCELLED' THEN 'CANCELLED'::"InvoiceInternalStatus"
    ELSE 'DRAFT'::"InvoiceInternalStatus"
  END,
  "irnStatus" = CASE "status"
    WHEN 'CANCELLED' THEN 'IRN_CANCELLED'::"TravelInvoiceIrnStatus"
    ELSE 'DRAFT'::"TravelInvoiceIrnStatus"
  END;

-- IRN-aware backfill (preferred over legacy status when IRN records exist).
UPDATE "TravelInvoice" ti
SET "irnStatus" = CASE
  WHEN ir."status" = 'ACTIVE' THEN 'IRN_GENERATED'::"TravelInvoiceIrnStatus"
  WHEN ir."status" = 'CANCELLED' THEN 'IRN_CANCELLED'::"TravelInvoiceIrnStatus"
  ELSE ti."irnStatus"
END
FROM "IRNRecord" ir
WHERE ir."travelInvoiceId" = ti."id";
