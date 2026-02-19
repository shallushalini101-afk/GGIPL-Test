ALTER TABLE "Invoice"
ADD COLUMN "billingMonth" TEXT;

CREATE INDEX "Invoice_billingMonth_idx" ON "Invoice"("billingMonth");
