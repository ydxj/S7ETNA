# API

- **Base URL:** `/api/v1` (health check at `/health`)
- **Interactive docs:** `http://localhost:4000/api/docs` (Swagger UI, non-production only)
- **Spec snapshot:** [`openapi.json`](openapi.json), with 115 paths and 125 operations, exported from the running server

## Conventions

| Topic | Convention |
|---|---|
| Auth | `Authorization: Bearer <accessToken>`. Every route requires it except those marked public (login, demo login, refresh, password reset, patient activation, demo account list) |
| Correlation | Send `X-Correlation-Id` (8 to 64 characters, `[A-Za-z0-9-]`) or one is generated; it is echoed in the response header and in every error body |
| Validation | Unknown fields are rejected (400); types are validated with class-validator using rules shared with the clients |
| Errors | `{ statusCode, error, message, code?, details?, correlationId }`. `code` is a stable identifier for clients (for example `NO_PATIENT_ACCESS`, `DOSE_ALREADY_RECORDED`, `PRESCRIPTION_WARNINGS`, `REAUTH_REQUIRED`) |
| Pagination | `?page=1&pageSize=25` (maximum 100), returning `{ items, total, page, pageSize }` (audit log) |
| Concurrency | Optimistic `version` on consultations, lab orders and doses; `409 STALE_VERSION` when another device updated first |
| Rate limits | 300 requests per minute by default; login 10/min; identification resolve 30/min; password reset 5/min; AI 20/min |
| Real time | socket.io namespace `/realtime`, authenticated with `auth.token`. Events: `patient:changed {patientId,type}` (after joining `patient:subscribe`, which is policy-checked) and `notification:new`. Signals only, no clinical data |

## Endpoint map

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/login`, `/auth/demo-login`, `/auth/refresh`, `/auth/logout`, `/auth/reauth`, `/auth/password-reset/request`, `/auth/password-reset/confirm`; `GET /auth/me`, `/auth/demo-accounts` |
| Patients | `GET /patients?q=`, `/patients/recent`, `/patients/:id`, `/patients/:id/summary`, `/patients/:id/timeline`; `POST /patients`, `/patients/duplicate-check`, `/patients/activate`, `/patients/:id/care-relationship`, `/patients/:id/duplicate-flags`; `GET /patients/duplicate-flags`, `POST /patients/duplicate-flags/:id/resolve` |
| Identification | `POST /patient-identity/resolve` `{ credential }` or `{ medicalId }` |
| NFC | `GET /nfc/patients/:id/cards`; `POST /nfc/cards`, `/nfc/cards/:id/revoke`, `/nfc/cards/:id/report-lost`, `/nfc/cards/:id/replace` |
| QR | `POST /qr/credentials`, `/qr/credentials/revoke-all` |
| Medical record | `GET /patients/:id/{allergies,conditions,diagnoses,notes,consultations,prescriptions,doses,medication-administrations,observations,lab-orders,admissions,documents}`; `POST /allergies`, `/conditions`, `/diagnoses`, `/clinical-notes`, `/nursing-notes`; `POST /records/:type/:id/amend`, `GET /records/:type/:id/history` |
| Consultations | `POST /consultations`, `GET /consultations/:id`, `PATCH /consultations/:id`, `POST /consultations/:id/complete` |
| Prescriptions | `GET /medications/catalog?q=`, `POST /prescriptions/check`, `POST /prescriptions`, `POST /prescriptions/:id/cancel` |
| Medication administration | `GET /medication-administrations/worklist`, `POST /medication-administrations` |
| Observations | `POST /observations` |
| Laboratory | `GET /laboratory/tests`, `GET /laboratory/orders`, `POST /laboratory/orders`, `/laboratory/orders/:id/status`, `/laboratory/orders/:id/results`, `/laboratory/orders/:id/validate` |
| Hospital | `GET /hospitals/current`, `/dashboard`, `/departments`, `/beds`, `/practitioners`, `/staff`; `POST /departments`, `/rooms`, `/beds/:id/status`, `/staff`; `PATCH /staff/:id` |
| Admissions | `GET /admissions?status=`, `POST /admissions`, `/admissions/:id/discharge-summary`, `/admissions/:id/discharge` |
| Appointments | `GET /appointments?date=`, `/appointments/slots`; `POST /appointments`, `/appointments/:id/check-in`, `/cancel`, `/reschedule` |
| Emergency | `POST /emergency-access` (header `X-Reauth-Token`), `GET /emergency-access/:id/summary`, `GET /emergency-access/review`, `POST /emergency-access/:id/review` |
| Patient self-service | `GET /me/overview`, `/me/appointments`, `/me/facilities`, `/me/access-history`, `/me/consents`, `/me/devices`, `/me/corrections`; `POST /me/consents`, `/me/allergies`, `/me/corrections`; `DELETE /me/devices/:id` |
| Notifications | `GET /notifications`, `POST /notifications/:id/read`, `/notifications/read-all`; `GET /notifications/preferences`, `PUT /notifications/preferences` `{ items: [{ kind, inApp, push }] }` (SECURITY cannot be switched off) |
| Documents | `POST /documents` (multipart), `GET /documents/:id/download` |
| AI | `GET /ai/info`, `POST /ai/messages`, `GET /ai/conversations`, `/ai/conversations/:id`, `POST /ai/messages/:id/feedback` |
| Platform | `GET /organizations`, `POST /organizations` `{ name, type, city }` (`409 ORG_NAME_TAKEN` on a duplicate name, case-insensitive), `PATCH /organizations/:id` `{ expectedUpdatedAt, name?, type?, city? }` (`409 STALE_VERSION`), `POST /organizations/:id/suspension`, `GET /organizations/platform/health`. Audited as `ORGANIZATION_CREATED`, `ORGANIZATION_UPDATED`, `ORGANIZATION_SUSPENDED`, `ORGANIZATION_REACTIVATED` |
| Hospital management (platform team only, permission `platform.hospital.manage`) | `GET /platform/hospitals?q=&organizationId=&status=`, `GET /platform/hospitals/:id`, `POST /platform/hospitals` `{ organizationId, name, code, type, status?, address, city, region?, phone, email?, initialAdmin? }`, `PATCH /platform/hospitals/:id` `{ expectedUpdatedAt, …fields }`. Types `CHU`, `CHR`, `CHP`, `HOPITAL_PUBLIC`, `CLINIQUE_PRIVEE`, `CENTRE_SANTE`; statuses `ACTIVE`, `LIMITED`, `SUSPENDED`, `CLOSED` (suspended or closed: the facility's staff get `401 HOSPITAL_UNAVAILABLE`, records are kept). Errors: `409 HOSPITAL_CODE_TAKEN`, `409 ADMIN_EMAIL_TAKEN`, `409 STALE_VERSION`, `409 HOSPITAL_HAS_ACTIVITY` (moving a hospital with staff or activity to another organisation). Audited as `HOSPITAL_REGISTERED`, `HOSPITAL_UPDATED`, `HOSPITAL_STATUS_CHANGED` |
| NFC, patient self-service | `GET /me/nfc` (cards in every state and card requests, never tokens), `POST /me/nfc/activate` `{ credential }` (activates a `PENDING` card of this patient; any other case returns a uniform `404 CARD_NOT_ACTIVATABLE`), `POST /me/nfc/requests` `{ reason: LOST\|DAMAGED\|NOT_RECEIVED\|OTHER, note? }`, `POST /me/nfc/requests/:id/cancel`; loss report via `POST /nfc/cards/:id/report-lost` |
| NFC, reception | `POST /nfc/cards` and `POST /nfc/cards/:id/replace` accept `requireActivation: true` (card stays `PENDING` until the patient taps it on their phone); `GET /nfc/patients/:id/requests` lists the patient's card requests, fulfilled automatically when the next card is issued |
| Audit | `GET /audit?page=&pageSize=&patientId=&action=&category=ACCESS\|CLINICAL\|SECURITY\|ADMIN`, `GET /audit/verify` |
| Directory and analytics | `GET /patients-directory?q=&status=ALL\|ADMITTED\|OUTPATIENT&departmentId=&sex=&ageMin=&ageMax=&city=&sort=name\|recent\|age&page=&pageSize=` (paginated, `facets.cities`; `highAlerts` only for clinical roles); `GET /analytics/overview` (facility totals, consultations per day, admissions per week, departments, medication administration over 7 days, operational alerts; platform view for PLATFORM_ADMIN; no clinical content); `GET /analytics/report?days=` |
| Professional workspaces | `GET /workspace/doctor` (inpatients with allergies and abnormal vitals, schedule, results to validate, recent and open consultations; DOCTOR only); `GET /workspace/consultations?page=`; `GET /workspace/nursing` (department inpatients and derived tasks DOSE, VITALS, LAB_SAMPLE, NURSING_NOTE with priorities) |
| Timeline filter | `GET /patients/:id/timeline?category=clinical\|medication\|laboratory\|nursing\|stay&limit=` |
| Public website | `POST /public/contact` `{ name, email, organization?, role, message, website }` — public, throttled to 5 per 10 minutes, honeypot `website` (filled submissions are acknowledged but not stored), no medical data; `GET /organizations/contact-requests`, `POST /organizations/contact-requests/:id/handled` (ORG_MANAGE) |
| FHIR (reference mapping) | `GET /fhir/Patient/:id/$everything` returns an R4 Bundle of Patient, AllergyIntolerance, Condition, MedicationRequest and vital-sign Observation. These mappings are not validated against national profiles, and S7ETNA does not claim conformance |

## Example: identify, then administer

```http
POST /api/v1/patient-identity/resolve
{ "credential": "s7n:1:Qm9…" }
→ 200 { "patient": { "id": "…", "medicalId": "S7-MA-YND3DSAA", … }, "method": "NFC",
        "access": { "allowed": true, "level": "CLINICAL", "basis": ["CARE_RELATIONSHIP","NETWORK_CONSENT"] } }

POST /api/v1/medication-administrations
{ "doseId": "…", "doseVersion": 1, "status": "ADMINISTERED", "occurredAt": "2026-11-08T08:04:00Z",
  "doseGiven": 2.5, "routeGiven": "ORAL", "identificationMethod": "NFC", "confirm": true,
  "checks": { "patient": true, "medication": true, "dose": true, "route": true, "time": true } }
→ 201 { "id": "…", "status": "ADMINISTERED", … }      second attempt → 409 DOSE_ALREADY_RECORDED
```
