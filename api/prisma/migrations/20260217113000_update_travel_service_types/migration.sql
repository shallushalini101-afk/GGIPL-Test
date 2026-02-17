UPDATE "TravelExpenseItem"
SET "category" = CASE
  WHEN lower(trim("category")) = 'flight' THEN 'Flight Charges'
  WHEN lower(trim("category")) = 'hotel' THEN 'Hotel Stay'
  WHEN lower(trim("category")) = 'cab' THEN 'Local Conveyance'
  WHEN lower(trim("category")) = 'train' THEN 'Local Conveyance'
  ELSE "category"
END
WHERE "category" IS NOT NULL;

UPDATE "TravelInvoiceItem"
SET "category" = CASE
  WHEN lower(trim("category")) = 'flight' THEN 'Flight Charges'
  WHEN lower(trim("category")) = 'hotel' THEN 'Hotel Stay'
  WHEN lower(trim("category")) = 'cab' THEN 'Local Conveyance'
  WHEN lower(trim("category")) = 'train' THEN 'Local Conveyance'
  ELSE "category"
END
WHERE "category" IS NOT NULL;
