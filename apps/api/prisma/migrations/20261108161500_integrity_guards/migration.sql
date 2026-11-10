-- Audit trail is append-only: block UPDATE and DELETE at the database level.
CREATE OR REPLACE FUNCTION s7_audit_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION s7_audit_block_mutation();
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON "audit_logs"
  FOR EACH STATEMENT EXECUTE FUNCTION s7_audit_block_mutation();

-- Medication administrations are immutable once recorded (corrections are new audit-tracked records).
CREATE OR REPLACE FUNCTION s7_medadmin_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'medication_administrations rows are immutable';
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER medadmin_no_update BEFORE UPDATE OR DELETE ON "medication_administrations"
  FOR EACH ROW EXECUTE FUNCTION s7_medadmin_block_mutation();

-- Data integrity constraints
ALTER TABLE "patients" ADD CONSTRAINT patients_medical_id_format CHECK ("medicalId" ~ '^[A-Z0-9]{2,4}-[A-Z]{2}-[0-9A-Z]{8}$');
ALTER TABLE "patients" ADD CONSTRAINT patients_dob_past CHECK ("dateOfBirth" <= CURRENT_DATE);
ALTER TABLE "prescription_items" ADD CONSTRAINT rx_item_dose_positive CHECK ("doseAmount" > 0);
ALTER TABLE "prescription_items" ADD CONSTRAINT rx_item_duration CHECK ("durationDays" BETWEEN 1 AND 365);
ALTER TABLE "prescription_items" ADD CONSTRAINT rx_item_dates CHECK ("endDate" >= "startDate");
ALTER TABLE "medication_batches" ADD CONSTRAINT batch_qty_nonneg CHECK ("quantity" >= 0);
ALTER TABLE "medication_dispensings" ADD CONSTRAINT dispense_qty_positive CHECK ("quantity" > 0);
ALTER TABLE "appointments" ADD CONSTRAINT appt_duration CHECK ("durationMin" BETWEEN 5 AND 240);
ALTER TABLE "emergency_access_sessions" ADD CONSTRAINT emergency_expiry CHECK ("expiresAt" > "createdAt");
ALTER TABLE "medication_administrations" ADD CONSTRAINT medadmin_reason_required
  CHECK ("status" = 'ADMINISTERED' OR ("reason" IS NOT NULL AND length("reason") > 0));

-- At most one open bed assignment per bed, and one active admission per patient per hospital.
CREATE UNIQUE INDEX bed_single_open_assignment ON "patient_bed_assignments" ("bedId") WHERE "endAt" IS NULL;
CREATE UNIQUE INDEX admission_single_active ON "hospital_admissions" ("patientId", "hospitalId") WHERE "status" = 'ADMITTED';
CREATE UNIQUE INDEX nfc_single_active_per_patient ON "nfc_cards" ("patientId") WHERE "status" = 'ACTIVE';
