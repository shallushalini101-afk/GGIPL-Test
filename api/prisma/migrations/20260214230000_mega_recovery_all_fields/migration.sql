-- 1. CompanySettings: Fix footer notes and drop legacy city
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='CompanySettings' AND column_name='invoiceFooterNotes') THEN
        ALTER TABLE "CompanySettings" ADD COLUMN "invoiceFooterNotes" TEXT DEFAULT '';
    END IF;
END $$;

-- 2. IRNRecord: Add Polymorphic Relations
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='IRNRecord' AND column_name='debitNoteId') THEN
        ALTER TABLE "IRNRecord" ADD COLUMN "debitNoteId" TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='IRNRecord' AND column_name='travelInvoiceId') THEN
        ALTER TABLE "IRNRecord" ADD COLUMN "travelInvoiceId" TEXT;
    END IF;
END $$;

-- 3. InvoiceSettings: Add standardized fields
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='InvoiceSettings' AND column_name='invoiceCity') THEN
        ALTER TABLE "InvoiceSettings" ADD COLUMN "invoiceCity" TEXT;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='InvoiceSettings' AND column_name='invoiceStateCode') THEN
        ALTER TABLE "InvoiceSettings" ADD COLUMN "invoiceStateCode" TEXT;
    END IF;
END $$;

-- 4. Data Fixes (NULL handling)
UPDATE "InvoiceSettings" SET "invoiceCity" = '' WHERE "invoiceCity" IS NULL;
UPDATE "InvoiceSettings" SET "invoiceStateCode" = '' WHERE "invoiceStateCode" IS NULL;
UPDATE "CompanySettings" SET "invoiceFooterNotes" = '' WHERE "invoiceFooterNotes" IS NULL;

-- 5. Enforce Constraints
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceCity" SET NOT NULL;
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceStateCode" SET NOT NULL;

-- 6. Indexes & Constraints (Idempotent)
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'IRNRecord_debitNoteId_key') THEN
        CREATE UNIQUE INDEX "IRNRecord_debitNoteId_key" ON "IRNRecord"("debitNoteId");
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'IRNRecord_travelInvoiceId_key') THEN
        CREATE UNIQUE INDEX "IRNRecord_travelInvoiceId_key" ON "IRNRecord"("travelInvoiceId");
    END IF;
END $$;

-- 7. Foreign Keys
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='IRNRecord_debitNoteId_fkey') THEN
        ALTER TABLE "IRNRecord" ADD CONSTRAINT "IRNRecord_debitNoteId_fkey" FOREIGN KEY ("debitNoteId") REFERENCES "DebitNote"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM information_schema.table_constraints WHERE constraint_name='IRNRecord_travelInvoiceId_fkey') THEN
        ALTER TABLE "IRNRecord" ADD CONSTRAINT "IRNRecord_travelInvoiceId_fkey" FOREIGN KEY ("travelInvoiceId") REFERENCES "TravelInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
