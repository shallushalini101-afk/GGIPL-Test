/*
  Warnings:

  - You are about to drop the column `employeeId` on the `PurchaseOrder` table. All the data in the column will be lost.
  - Added the required column `accountId` to the `Invoice` table without a default value. This is not possible if the table is not empty.
  - Added the required column `gstRate` to the `POItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `hsnSac` to the `POItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `serviceId` to the `POItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `accountId` to the `PurchaseOrder` table without a default value. This is not possible if the table is not empty.
  - Added the required column `poId` to the `TravelInvoice` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "PurchaseOrder" DROP CONSTRAINT "PurchaseOrder_employeeId_fkey";

-- AlterTable
ALTER TABLE "Employee" ADD COLUMN     "aadharNumber" TEXT,
ADD COLUMN     "accountNumber" TEXT,
ADD COLUMN     "address" TEXT,
ADD COLUMN     "bankName" TEXT,
ADD COLUMN     "branchName" TEXT,
ADD COLUMN     "dateOfBirth" TIMESTAMP(3),
ADD COLUMN     "email" TEXT,
ADD COLUMN     "esiNumber" TEXT,
ADD COLUMN     "ifscCode" TEXT,
ADD COLUMN     "panNumber" TEXT,
ADD COLUMN     "pfAccountNumber" TEXT,
ADD COLUMN     "uanNumber" TEXT;

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "accountId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "POItem" ADD COLUMN     "gstRate" DECIMAL(5,2) NOT NULL,
ADD COLUMN     "hsnSac" TEXT NOT NULL,
ADD COLUMN     "serviceId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "PurchaseOrder" DROP COLUMN "employeeId",
ADD COLUMN     "accountId" TEXT NOT NULL,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "TravelInvoice" ADD COLUMN     "advancePaid" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "amendmentNeeded" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "billsNotYetInvoiced" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "billsPendingSubmission" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "billsSubmitted" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "invoicesRaised" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "poBalanceRemaining" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "poId" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "label" TEXT,
ADD COLUMN     "phone" TEXT;

-- CreateTable
CREATE TABLE "PurchaseOrderEmployee" (
    "poId" TEXT NOT NULL,
    "employeeId" TEXT NOT NULL,

    CONSTRAINT "PurchaseOrderEmployee_pkey" PRIMARY KEY ("poId","employeeId")
);

-- CreateTable
CREATE TABLE "ServiceType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "hsnSac" TEXT NOT NULL,
    "defaultGst" DECIMAL(5,2) NOT NULL,
    "description" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "companyName" TEXT NOT NULL,
    "pan" TEXT NOT NULL,
    "gstNumber" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "email" TEXT,
    "phoneNumber" TEXT,
    "contactPerson" TEXT,
    "address" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "stateCode" TEXT NOT NULL,
    "pincode" TEXT NOT NULL,
    "gstJurisdiction" TEXT NOT NULL,
    "gstRange" TEXT NOT NULL,
    "gstDivision" TEXT NOT NULL,
    "gstCommissionerate" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseOrderEmployee_employeeId_idx" ON "PurchaseOrderEmployee"("employeeId");

-- CreateIndex
CREATE UNIQUE INDEX "ServiceType_code_key" ON "ServiceType"("code");

-- CreateIndex
CREATE INDEX "ServiceType_name_idx" ON "ServiceType"("name");

-- CreateIndex
CREATE INDEX "ServiceType_hsnSac_idx" ON "ServiceType"("hsnSac");

-- CreateIndex
CREATE INDEX "Account_companyName_idx" ON "Account"("companyName");

-- CreateIndex
CREATE INDEX "Account_gstNumber_idx" ON "Account"("gstNumber");

-- CreateIndex
CREATE INDEX "Account_pan_idx" ON "Account"("pan");

-- AddForeignKey
ALTER TABLE "PurchaseOrder" ADD CONSTRAINT "PurchaseOrder_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderEmployee" ADD CONSTRAINT "PurchaseOrderEmployee_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseOrderEmployee" ADD CONSTRAINT "PurchaseOrderEmployee_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "POItem" ADD CONSTRAINT "POItem_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "ServiceType"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TravelInvoice" ADD CONSTRAINT "TravelInvoice_poId_fkey" FOREIGN KEY ("poId") REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
