-- Populate existing rows with empty strings to avoid Prisma conversion errors
UPDATE "InvoiceSettings" SET "invoiceStateCode" = '' WHERE "invoiceStateCode" IS NULL;
UPDATE "InvoiceSettings" SET "invoiceCity" = '' WHERE "invoiceCity" IS NULL;

-- Enforce NOT NULL as per schema.prisma
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceStateCode" SET NOT NULL;
ALTER TABLE "InvoiceSettings" ALTER COLUMN "invoiceCity" SET NOT NULL;
