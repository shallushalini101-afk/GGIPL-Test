-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE 'USER';

-- AlterTable
ALTER TABLE "CreditNote" ADD COLUMN     "poDate" TIMESTAMP(3),
ADD COLUMN     "poNumber" TEXT;
