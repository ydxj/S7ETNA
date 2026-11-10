# Testing

## Commands

| Scope | Command |
|---|---|
| Everything (builds shared packages first) | `pnpm test` |
| Typecheck every workspace | `pnpm typecheck` |
| API unit + end-to-end | `pnpm --filter @s7etna/api test` |
| Desktop renderer (Vitest + Testing Library, jsdom) | `pnpm --filter @s7etna/desktop test` |
| Shared packages (`node:test`) | `pnpm -r --filter "./packages/*" test` |
| Mobile (typecheck; Metro bundle check below) | `pnpm --filter @s7etna/mobile test` |

The API end-to-end suite boots the real Nest application (guards, validation pipe, filters) against PostgreSQL. Its global setup **drops and recreates** the database named in `TEST_DATABASE_URL`, and refuses to run unless that name ends in `_test`. It then migrates and seeds it. Never point `TEST_DATABASE_URL` at a database you care about.

## What is covered

**Identity:** Medical ID validity and uniqueness across all rows; duplicate detection (same national ID → 409, similar name + date of birth → review required); NFC token resolves without leaking data; only an HMAC is stored; revocation is immediate; replacement keeps the Medical ID; unknown and malformed credentials fail identically; QR rotation and expiry; NFC and QR resolve to the same identity.

**Permissions:** receptionist gets administrative data only; hospital admin and platform admin get no record access; a doctor from another organisation is denied when changing the URL; a nurse cannot prescribe; a patient cannot write clinical records or read another patient; cross-organisation visibility follows the patient's consent and its withdrawal.

**Clinical workflow:** consultation with optimistic-version conflict; diagnosis attributed to its author; an allergy-matching prescription requires acknowledgement; prescriptions generate scheduled doses; administration requires confirmation and all five checks; concurrent double administration produces exactly one record; refusal requires a reason; administrations are immutable at the database level; implausible vitals are rejected and abnormal values flagged; the timeline is chronological, and clinical events are hidden from reception; amendments keep the original version; only the author completes a consultation.

**Laboratory:** status transitions, hidden unvalidated values, validation permission and the four-eyes rule, abnormal flags.

**Hospital:** admission to a bed, double-booking prevented, discharge requires a summary, bed moves to cleaning; nurse worklist.

**Emergency:** no access without a care relationship; re-authentication required; verified-flag summary with the blood-group disclaimer; time-limited; audited; patient notified; receptionist refused.

**AI:** answers from the actual prescription; refuses dose changes; escalates urgent symptoms (fr/en/ar unit cases); patients only.

**Security:** unauthenticated and invalid tokens; refresh-token reuse revokes the whole family; logout invalidates the access token immediately; lockout after 5 failures; strict input validation (unknown fields, phone format, UUIDs); disguised executables and EICAR uploads rejected; the audit log is append-only (UPDATE and DELETE fail) and the hash chain verifies; audit metadata carries no names or diagnoses; demo login is refused when demo mode is off.

**Demonstration data and workspaces** (`test/workspaces.e2e-spec.ts`): the seed meets the volume targets (patients, doctors, nurses, receptionists, admins, appointments, consultations, prescriptions, lab results, administrations, nursing notes, departments) and is coherent (no dose after discharge, audit chain verifies); the patient directory paginates and filters, hides clinical alert counts from non-clinical roles, never returns another organisation's patients, and refuses admins without permission and patients; analytics return real counts and no clinical terms, the platform view is separate, nurses are refused; the doctor and nursing workspaces return the right patients, and a nursing task disappears once the dose is administered; timeline category filtering; notification preferences (SECURITY cannot be disabled); the assistant explains NT-proBNP from the glossary, reads the patient's own lab results, and returns 404 for another patient's conversation; realtime: an authorised subscriber receives `patient:changed`, an unauthorised one is refused, a forged token is disconnected; the public contact form accepts valid input without authentication, rejects invalid input and unknown roles, silently drops honeypot submissions, and its list is readable only by the platform administrator.

**Shared packages:** i18n completeness (Arabic and English have no missing keys), interpolation and RTL; Medical ID checksum and normalisation; credential parsing; vitals; phone normalisation; name similarity; Morocco time-zone conversion; API client single-flight refresh, token rotation and error mapping.

**Desktop renderer:** French default and Arabic RTL switch; provenance badges; keyboard-wedge scanner accepts reader input and ignores normal typing; pagination range and disabled navigation; data table row activation by click and Enter, and empty state; segmented filter; area and grouped-bar charts render accessible SVG from their data.

**Architectural update** (`test/platform-nfc.e2e-spec.ts`):
- **Pharmacist removal:** the role is absent from the role matrix, the database enum, the permission table and the demo accounts; the pharmacy endpoints return 404; staff cannot be created with the role; prescriptions and the nurse worklist still work.
- **Organization management:** creation and editing refused to every non-platform role, validation, duplicate name (case-insensitive), stale version, audited; a hospital can be added to a new organization at once.
- **Hospital management:** refused (403/401) to hospital administrators, clinicians, reception, patients and anonymous callers; creation with an initial administrator, input validation, duplicate identifier; editing with optimistic concurrency (stale version → 409); audited status changes; a hospital with activity cannot change organisation, an empty one can; patient and encounter counts unchanged; suspending a hospital blocks its staff (`HOSPITAL_UNAVAILABLE`).
- **Patient NFC cards:** list without tokens, loss report (own card only), replacement request (one open at a time) visible to reception and fulfilled by the next issue; a pending card cannot identify anyone; only the card holder can activate it (another patient, a QR token or staff are refused); activation is audited.
- **Professional NFC identification:** doctor and nurse get clinical access, reception administrative, a doctor from another organisation gets identity only and a 403 on the record.

The migration for this update was also checked on a copy of the development database (pharmacist accounts disabled, roles and audit rows preserved, hospitals classified) before being applied.

## Latest results (9 November 2026, Windows 11, Node 24, PostgreSQL 18)

| Suite | Result |
|---|---|
| API (Jest: unit + e2e, 4 suites) | **76 / 76 passed** |
| Desktop renderer (Vitest, 2 files) | **9 / 9 passed** |
| Shared packages (`node:test`) | **13 / 13 passed** (i18n 3, validation 6, api-client 2, utilities 2) |
| Typecheck, all workspaces (API, desktop, mobile, website, packages) | **passed** |
| Translation keys (`scripts/i18n-missing.mjs`) | **0 missing** in desktop and mobile |
| Mobile Metro bundle (`expo export --platform android`) | **succeeded** (6.7 MB Hermes bundle) |
| Desktop production build (Vite + esbuild) | **succeeded** |
| Website production build (Vite) | **succeeded** |

## Not yet automated (manual or pending)

- Playwright end-to-end tests of the Electron UI. The main flows (login, receptionist dashboard, registration, simulated NFC issue and tap, doctor record view, Arabic RTL) were exercised manually in the browser preview of the renderer.
- React Native component and device tests: NFC on real phones, camera QR, the biometric lock, offline behaviour. The redesigned mobile screens were typechecked, bundled and checked against the live API (every endpoint they call returns 200 for the right role), but were **not rendered on a device or emulator** in this environment.
- Visual checks of the desktop pages and the public website were done from real screenshots (Electron `capturePage`), not by automated visual regression.
- PC/SC reader hardware tests.
- Load, performance and penetration testing.
