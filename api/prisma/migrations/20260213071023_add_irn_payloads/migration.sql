-- AlterTable
ALTER TABLE "IRNRecord" ADD COLUMN     "cancelRequestJson" JSONB,
ADD COLUMN     "cancelResponseJson" JSONB,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "errorCode" TEXT,
ADD COLUMN     "errorMessage" TEXT,
ADD COLUMN     "genRequestJson" JSONB,
ADD COLUMN     "genResponseJson" JSONB,
ADD COLUMN     "generatedAt" TIMESTAMP(3);
