# Database design

PostgreSQL. The schema is in `apps/api/prisma/schema.prisma` and the migrations are in `apps/api/prisma/migrations`. The model is normalised, with no single JSON blob for the medical record. JSON is used only for audit metadata, timeline display details and the administration checklist.

## Entity-relationship overview

```mermaid
erDiagram
  ORGANIZATION ||--o{ HOSPITAL : owns
  HOSPITAL ||--o{ DEPARTMENT : has
  DEPARTMENT ||--o{ ROOM : has
  ROOM ||--o{ BED : has
  USER ||--o{ USER_ROLE : has
  USER ||--o{ HOSPITAL_STAFF : "employed as"
  HOSPITAL ||--o{ HOSPITAL_STAFF : employs
  ROLE ||--o{ ROLE_PERMISSION : grants
  USER ||--o| PATIENT : "patient account"
  PATIENT ||--o{ PATIENT_IDENTIFIER : "CIN, hashed"
  PATIENT ||--o{ NFC_CARD : "identified by"
  PATIENT ||--o{ QR_CREDENTIAL : "identified by"
  PATIENT ||--o{ CARE_RELATIONSHIP : "known to"
  ORGANIZATION ||--o{ CARE_RELATIONSHIP : has
  PATIENT ||--o{ PATIENT_CONSENT : grants
  PATIENT ||--o{ ACCESS_GRANT : has
  PATIENT ||--o{ EMERGENCY_ACCESS_SESSION : has
  PATIENT ||--o{ ENCOUNTER : has
  ENCOUNTER ||--o{ DIAGNOSIS : records
  ENCOUNTER ||--o{ PRESCRIPTION : issues
  PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : contains
  MEDICATION_CATALOG ||--o{ PRESCRIPTION_ITEM : references
  PRESCRIPTION_ITEM ||--o{ SCHEDULED_DOSE : generates
  SCHEDULED_DOSE ||--o| MEDICATION_ADMINISTRATION : "recorded once"
  PATIENT ||--o{ NFC_CARD_REQUEST : "asks for"
  PATIENT ||--o{ ALLERGY : has
  PATIENT ||--o{ CONDITION : has
  PATIENT ||--o{ OBSERVATION : has
  PATIENT ||--o{ CLINICAL_NOTE : has
  PATIENT ||--o{ LAB_ORDER : has
  LAB_ORDER ||--o{ LAB_RESULT : yields
  PATIENT ||--o{ HOSPITAL_ADMISSION : has
  HOSPITAL_ADMISSION ||--o{ BED_ASSIGNMENT : uses
  BED ||--o{ BED_ASSIGNMENT : hosts
  HOSPITAL_ADMISSION ||--o| DISCHARGE_SUMMARY : closes
  PATIENT ||--o{ APPOINTMENT : books
  PATIENT ||--o{ TIMELINE_EVENT : has
  PATIENT ||--o{ MEDICAL_DOCUMENT : has
  PATIENT ||--o{ AI_CONVERSATION : has
  AI_CONVERSATION ||--o{ AI_MESSAGE : contains
  AI_MESSAGE ||--o{ AI_FEEDBACK : receives
```

## Key design choices

- **UUID primary keys** everywhere except `audit_logs`, which uses bigserial so the chain can be verified in order.
- **Permanent identity.** `patients.medicalId` is UNIQUE, with a CHECK on its format. The national ID (CIN) is never stored in clear: `patient_identifiers` keeps `HMAC(pepper, "CIN:<value>")`, UNIQUE per system, plus a masked display value.
- **Credentials.** `nfc_cards.tokenHash` and `qr_credentials.tokenHash` are UNIQUE HMACs. A partial unique index enforces one active card per patient.
- **Provenance.** `allergies`, `conditions` and `diagnoses` carry `verification` (`PATIENT_REPORTED`, `IMPORTED`, `PROFESSIONALLY_VERIFIED`) and `authorId`.
- **Versioning.** Amendable tables have `status` (`ACTIVE`, `AMENDED`, `ENTERED_IN_ERROR`, `RESOLVED`), `supersedesId` (a UNIQUE self-reference) and `amendReason`. Only the original row's status is ever updated.
- **Medication safety in the schema.** `(prescriptionItemId, scheduledAt)` is UNIQUE on scheduled doses. `medication_administrations.doseId` is UNIQUE, so a dose can be recorded only once even under concurrent requests. A trigger makes administrations immutable, and a CHECK requires a reason for any outcome other than administered.
- **Beds and admissions.** Partial unique indexes allow at most one open assignment per bed and one active admission per patient per hospital. The bed `version` column provides optimistic locking.
- **Timeline.** `timeline_events` is written in the same transaction as the source record. Its `sensitivity` column (`CLINICAL` or `ADMINISTRATIVE`) keeps clinical events away from administrative roles.
- **Audit.** `audit_logs` stores `prevHash` and `hash = SHA-256(prevHash + canonical(row))`. Triggers block UPDATE, DELETE and TRUNCATE. Metadata holds identifiers and counts only, never clinical content.
- **Integrity constraints** (migration `integrity_guards`): positive doses, durations from 1 to 365 days, `endDate >= startDate`, non-negative stock, appointment duration bounds, emergency-session expiry after creation, and no date of birth in the future.
- **Indexes** on every foreign key used for lookups, plus `(patientId, occurredAt)`, `(hospitalId, status)` and `(hospitalId, scheduledAt, status)` for worklists and the timeline.

## Migrations and seed

| Command | Effect |
|---|---|
| `pnpm --filter @s7etna/api prisma:migrate` | Apply migrations (`prisma migrate deploy`) |
| `pnpm --filter @s7etna/api seed` | Load synthetic demo data (does nothing if the database is already seeded) |
| `pnpm db:reset` | Drop, re-migrate and re-seed the local demo database (destructive) |

The end-to-end test harness recreates its own database and refuses any database name that does not end in `_test`. It has to start fresh because an append-only audit chain cannot be cleaned in place.

## Backups

`docker-compose.yml` includes a `pg-backup` service (nightly `pg_dump -Fc`, 14-day retention) as a development reference. Production requires managed backups with point-in-time recovery, encryption and regular restore drills; see [DEPLOYMENT](../user-guides/DEPLOYMENT.md).
