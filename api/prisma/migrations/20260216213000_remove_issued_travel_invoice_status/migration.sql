DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_enum e ON t.oid = e.enumtypid
    WHERE t.typname = 'TravelInvoiceStatus' AND e.enumlabel = 'ISSUED'
  ) THEN
    UPDATE "TravelInvoice"
    SET "status" = 'SUBMITTED'
    WHERE "status"::text = 'ISSUED';

    ALTER TYPE "TravelInvoiceStatus" RENAME TO "TravelInvoiceStatus_old";

    CREATE TYPE "TravelInvoiceStatus" AS ENUM (
      'DRAFT',
      'SUBMITTED',
      'PAID',
      'REJECTED',
      'CANCELLED'
    );

    ALTER TABLE "TravelInvoice"
      ALTER COLUMN "status" DROP DEFAULT;

    ALTER TABLE "TravelInvoice"
      ALTER COLUMN "status" TYPE "TravelInvoiceStatus"
      USING ("status"::text::"TravelInvoiceStatus");

    ALTER TABLE "TravelInvoice"
      ALTER COLUMN "status" SET DEFAULT 'DRAFT';

    DROP TYPE "TravelInvoiceStatus_old";
  END IF;
END $$;
