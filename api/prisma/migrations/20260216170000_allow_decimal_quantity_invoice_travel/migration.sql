ALTER TABLE "InvoiceItem"
ALTER COLUMN "quantity" TYPE DECIMAL(12,2)
USING "quantity"::DECIMAL(12,2);

ALTER TABLE "TravelExpenseItem"
ALTER COLUMN "quantity" TYPE DECIMAL(12,2)
USING "quantity"::DECIMAL(12,2);

