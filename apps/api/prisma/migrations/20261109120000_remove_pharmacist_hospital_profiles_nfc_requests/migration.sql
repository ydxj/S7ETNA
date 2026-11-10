-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Retire the Pharmacist role.
--    Pharmacist accounts lose their role and memberships; accounts left without any role are
--    disabled and their sessions revoked. User rows are kept so audit-trail references stay valid.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TEMP TABLE _pharmacist_users AS
  SELECT DISTINCT "userId" AS id FROM "user_roles" WHERE "role"::text = 'PHARMACIST'
  UNION SELECT DISTINCT "userId" FROM "hospital_staff" WHERE "role"::text = 'PHARMACIST';

DELETE FROM "hospital_staff" WHERE "role"::text = 'PHARMACIST';
DELETE FROM "user_roles" WHERE "role"::text = 'PHARMACIST';
DELETE FROM "role_permissions" WHERE "role"::text = 'PHARMACIST' OR "permissionCode" IN ('pharmacy.dispense', 'inventory.manage');
DELETE FROM "roles" WHERE "role"::text = 'PHARMACIST';
DELETE FROM "permissions" WHERE "code" IN ('pharmacy.dispense', 'inventory.manage');

UPDATE "users" SET "status" = 'DISABLED'
  WHERE "id" IN (SELECT id FROM _pharmacist_users)
    AND NOT EXISTS (SELECT 1 FROM "user_roles" ur WHERE ur."userId" = "users"."id");
UPDATE "refresh_tokens" SET "revokedAt" = now()
  WHERE "revokedAt" IS NULL AND "userId" IN (SELECT id FROM "users" WHERE "status" = 'DISABLED' AND "id" IN (SELECT id FROM _pharmacist_users));

DROP TABLE _pharmacist_users;

-- Fails loudly instead of silently converting if any record still references the role.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM "clinical_notes" WHERE "authorRole"::text = 'PHARMACIST') THEN
    RAISE EXCEPTION 'clinical_notes authored with role PHARMACIST exist; reassign them before migrating';
  END IF;
  IF EXISTS (SELECT 1 FROM "organizations" WHERE "type"::text = 'PHARMACY') THEN
    RAISE EXCEPTION 'organizations of type PHARMACY exist; reclassify them before migrating';
  END IF;
END $$;

-- CreateEnum
CREATE TYPE "HospitalType" AS ENUM ('CHU', 'CHR', 'CHP', 'HOPITAL_PUBLIC', 'CLINIQUE_PRIVEE', 'CENTRE_SANTE');

-- CreateEnum
CREATE TYPE "HospitalStatus" AS ENUM ('ACTIVE', 'LIMITED', 'SUSPENDED', 'CLOSED');

-- AlterEnum
BEGIN;
CREATE TYPE "OrgType_new" AS ENUM ('PUBLIC_HOSPITAL_GROUP', 'UNIVERSITY_HOSPITAL', 'PRIVATE_CLINIC', 'LABORATORY');
ALTER TABLE "organizations" ALTER COLUMN "type" TYPE "OrgType_new" USING ("type"::text::"OrgType_new");
ALTER TYPE "OrgType" RENAME TO "OrgType_old";
ALTER TYPE "OrgType_new" RENAME TO "OrgType";
DROP TYPE "public"."OrgType_old";
COMMIT;

-- The FK between role_permissions and roles must not span two different enum types mid-conversion.
ALTER TABLE "role_permissions" DROP CONSTRAINT "role_permissions_role_fkey";

-- AlterEnum
BEGIN;
CREATE TYPE "Role_new" AS ENUM ('PATIENT', 'DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'HOSPITAL_ADMIN', 'PLATFORM_ADMIN');
ALTER TABLE "roles" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "role_permissions" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "user_roles" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "hospital_staff" ALTER COLUMN "role" TYPE "Role_new" USING ("role"::text::"Role_new");
ALTER TABLE "clinical_notes" ALTER COLUMN "authorRole" TYPE "Role_new" USING ("authorRole"::text::"Role_new");
ALTER TYPE "Role" RENAME TO "Role_old";
ALTER TYPE "Role_new" RENAME TO "Role";
DROP TYPE "public"."Role_old";
COMMIT;

ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_fkey" FOREIGN KEY ("role") REFERENCES "roles"("role") ON DELETE RESTRICT ON UPDATE CASCADE;

-- DropForeignKey
ALTER TABLE "public"."medication_batches" DROP CONSTRAINT "medication_batches_medicationId_fkey";

-- DropForeignKey
ALTER TABLE "public"."medication_dispensings" DROP CONSTRAINT "medication_dispensings_batchId_fkey";

-- DropForeignKey
ALTER TABLE "public"."medication_dispensings" DROP CONSTRAINT "medication_dispensings_prescriptionItemId_fkey";

-- AlterTable
ALTER TABLE "hospitals" ADD COLUMN     "address" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "status" "HospitalStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "type" "HospitalType" NOT NULL DEFAULT 'HOPITAL_PUBLIC';

-- AlterTable
ALTER TABLE "prescription_items" DROP COLUMN "dispensedQuantity";

-- DropTable
DROP TABLE "public"."medication_batches";

-- DropTable
DROP TABLE "public"."medication_dispensings";

-- CreateTable
CREATE TABLE "nfc_card_requests" (
    "id" UUID NOT NULL,
    "patientId" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fulfilledAt" TIMESTAMP(3),
    "fulfilledCardId" UUID,

    CONSTRAINT "nfc_card_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "nfc_card_requests_patientId_status_idx" ON "nfc_card_requests"("patientId", "status");

-- AddForeignKey
ALTER TABLE "nfc_card_requests" ADD CONSTRAINT "nfc_card_requests_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "patients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Classify the existing demonstration hospitals.
-- ─────────────────────────────────────────────────────────────────────────────
UPDATE "hospitals" SET "type" = 'CHU' WHERE "code" = 'CHU-OUJ';
UPDATE "hospitals" SET "type" = 'CLINIQUE_PRIVEE' WHERE "code" = 'ATL-CASA';
UPDATE "hospitals" SET "type" = 'HOPITAL_PUBLIC' WHERE "code" = 'IBS-RBA';
