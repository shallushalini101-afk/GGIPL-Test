-- 1. IRNRecord: Add Polymorphic Relations
ALTER TABLE "IRNRecord" ADD COLUMN IF NOT EXISTS "debitNoteId" TEXT;
ALTER TABLE "IRNRecord" ADD COLUMN IF NOT EXISTS "travelInvoiceId" TEXT;

-- 2. InvoiceSettings: Add standardized fields
ALTER TABLE "InvoiceSettings" ADD COLUMN IF NOT EXISTS "invoiceCity" TEXT;
ALTER TABLE "InvoiceSettings" ADD COLUMN IF NOT EXISTS "invoiceStateCode" TEXT;

-- 3. CompanySettings: Add footer notes
ALTER TABLE "CompanySettings" ADD COLUMN IF NOT EXISTS "invoiceFooterNotes" TEXT DEFAULT '';

-- 4. Data Fixes (NULL handling)
UPDATE "InvoiceSettings" SET "invoiceCity" = '' WHERE "invoiceCity" IS NULL;
UPDATE "InvoiceSettings" SET "invoiceStateCode" = '' WHERE "invoiceStateCode" IS NULL;
UPDATE "CompanySettings" SET "invoiceFooterNotes" = '' WHERE "invoiceFooterNotes" IS NULL;

-- 5. Enforce NOT NULL
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceCity" SET NOT NULL;
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceStateCode" SET NOT NULL;

-- 6. Indexes (Idempotent)
CREATE UNIQUE INDEX IF NOT EXISTS "IRNRecord_debitNoteId_key" ON "IRNRecord"("debitNoteId");
CREATE UNIQUE INDEX IF NOT EXISTS "IRNRecord_travelInvoiceId_key" ON "IRNRecord"("travelInvoiceId");
