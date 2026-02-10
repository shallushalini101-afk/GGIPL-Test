/*
  Warnings:

  - The values [DRAFT,APPROVED,PARTIALLY_INVOICED,FULLY_INVOICED,SUPERSEDED] on the enum `POStatus` will be removed. If these variants are still used in the database, this will fail.

*/
-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'CANCELLED');

-- AlterEnum
BEGIN;
CREATE TYPE "POStatus_new" AS ENUM ('ORIGINAL', 'AMENDED_ACTIVE');
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" TYPE "POStatus_new" USING ("status"::text::"POStatus_new");
ALTER TYPE "POStatus" RENAME TO "POStatus_old";
ALTER TYPE "POStatus_new" RENAME TO "POStatus";
DROP TYPE "POStatus_old";
ALTER TABLE "PurchaseOrder" ALTER COLUMN "status" SET DEFAULT 'ORIGINAL';
COMMIT;

-- AlterTable
ALTER TABLE "PurchaseOrder" ADD COLUMN     "poTitles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "projectName" TEXT,
ADD COLUMN     "projectStatus" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
ALTER COLUMN "status" SET DEFAULT 'ORIGINAL';
