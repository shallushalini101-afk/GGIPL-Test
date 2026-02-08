-- Add values to enums
ALTER TYPE "InvoiceStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';
ALTER TYPE "CreditNoteStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

-- CreateEnum
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'TravelInvoiceStatus') THEN
    CREATE TYPE "TravelInvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'CANCELLED');
  END IF;
END $$;

-- AlterTable
ALTER TABLE "TravelInvoice"
  ADD COLUMN IF NOT EXISTS "status" "TravelInvoiceStatus" NOT NULL DEFAULT 'DRAFT';
