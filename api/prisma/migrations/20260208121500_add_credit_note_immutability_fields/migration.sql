-- AlterTable
ALTER TABLE "CreditNote"
  ADD COLUMN IF NOT EXISTS "immutableAt" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "immutableReason" TEXT;