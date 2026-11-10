-- AlterTable
ALTER TABLE "departments" ADD COLUMN     "description" TEXT,
ADD COLUMN     "headUserId" UUID,
ADD COLUMN     "phoneExt" TEXT;

-- AlterTable
ALTER TABLE "patients" ADD COLUMN     "insuranceMasked" TEXT,
ADD COLUMN     "insuranceProvider" TEXT,
ADD COLUMN     "occupation" TEXT;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "phone" TEXT;
