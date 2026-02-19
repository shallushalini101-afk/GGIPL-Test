ALTER TABLE "TravelInvoice"
ADD COLUMN "billingMonth" TEXT;

CREATE INDEX "TravelInvoice_billingMonth_idx" ON "TravelInvoice"("billingMonth");
