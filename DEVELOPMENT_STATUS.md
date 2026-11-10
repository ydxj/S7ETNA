# Development status

_Last updated: 9 November 2026_

## Architectural update — NFC on mobile, hospital management, Pharmacist removed (9 November 2026)

**Inspection findings.**
- **NFC.** Professionals could already scan a card on mobile through the central `resolve` service, but the reader collapsed every hardware problem into one message. Patients could only see their active card and report it lost: there was no view of other card states, no activation and no replacement request.
- **Hospital management.** The API could create a hospital (`POST /organizations/:id/hospitals`), but there was no listing, no editing, no type, address or status, and no UI.
- **Pharmacist role.** It was present in the role matrix, two permissions, the Prisma enum, two demo accounts, the pharmacy module (queue, dispensing, stock batches), a desktop page and navigation, dashboard alerts, translations, the seed, tests, the website and the documentation.

**Completed.**
- **Pharmacist removed** everywhere:
  - Removed:
    - The role, its two permissions (`pharmacy.dispense`, `inventory.manage`) and the `PHARMACY` organisation type.
    - The pharmacy module and endpoints, the desktop page, its navigation and dashboard alerts.
    - The `medication_batches` and `medication_dispensings` tables and `prescription_items.dispensedQuantity`.
    - The demo pharmacists, the `MEDICATION_DISPENSED` timeline type, and the related translations, website copy and documentation.
  - **Migration** `20261109120000_…`: pharmacist accounts lose the role and membership and are disabled, and their sessions are revoked. User rows and audit entries are kept, and the migration aborts if any record still references the role.
  - **Unchanged:** prescribing, nurse schedules and administration, safety checks, medication history and patient reminders.
- **Hospital management for the platform team only:**
  - **Permission:** a new permission, `platform.hospital.manage`, held only by `PLATFORM_ADMIN`.
  - **Endpoints:** `GET/POST/PATCH /platform/hospitals` covering type, identifier, address, city, region, contacts, organisation and operational status, plus an optional first administrator.
  - **Safeguards:**
    - Validation and optimistic concurrency on edits.
    - Moving a hospital to another organisation is refused once it has staff or activity.
    - A suspended or closed hospital blocks its staff (`HOSPITAL_UNAVAILABLE`) while keeping its records.
    - Every change is audited.
  - **Desktop:** an **Hôpitaux** page with search, status filter and the **Ajouter un hôpital** button, plus an edit dialog with confirmation, loading, success and error states.
  - The old `POST /organizations/:id/hospitals` was replaced.
- **Organization management for the platform team:**
  - **Desktop:** an **Ajouter une organisation** button and an edit action on the Établissements page (name, type, head-office city), with validation, confirmation, loading, success and error states.
  - **API:** `POST /organizations` now refuses duplicate names (case-insensitive), and the new `PATCH /organizations/:id` uses optimistic concurrency. Both are audited and restricted to `org.manage` (platform administrators). Tested: refused to other roles, validation, duplicate name, stale version, and a hospital added straight into a new organization.
- **Patient NFC card management:**
  - **API:** `GET /me/nfc`, activation by tap of a `PENDING` card (proof of possession checked by the server), replacement requests and their cancellation.
  - **Reception:** can issue or replace a card with *Activation par le patient* and sees the patient's open requests, fulfilled automatically.
  - **Mobile:** a **Ma carte NFC** screen with status, activation, loss report, request and card history.
- **Professional NFC scanning (doctors and nurses):**
  - A shared `NfcReader` with specific handling for NFC off (opens settings), no NFC hardware, and Expo Go or a build without the module, falling back to QR and Medical ID.
  - Tag parsing (`findNfcCredential`) is unit-tested, the access level is shown translated, and the labelled simulation is kept.

**Test results (executed):**
- API: 76/76, including 13 new end-to-end tests for this update.
- Packages: 13/13. Desktop: 9/9.
- Typecheck is clean in every workspace, with 0 missing translation keys.
- API, desktop and website production builds, and the mobile Metro export, all succeed.
- The migration was verified on a copy of the development database, then applied to it.

**Remaining work and known issues:**
- **Hardware not tested:** NFC reading on a real phone (Android or iPhone) with a physical card.
- **Mobile layout:** the new mobile screens are typechecked and bundled but not rendered on a device.
- **Physical cards:** issued from the desktop in simulation mode only. Writing a physical card from the desktop is still on the roadmap; use an NDEF writer app for now.
- **Release APK out of date:** `apps/mobile/release/S7ETNA-0.1.0-android-arm64.apk` predates this update and needs rebuilding to include it.

## Product transformation: audit and plan

The transformation directive was applied to the existing architecture (API, desktop, mobile, shared packages); nothing was rebuilt from scratch. The audit found:

| Finding | Priority | Resolution |
|---|---|---|
| Demo data too small to demonstrate a hospital (a handful of patients, empty dashboards) | P1 | New scenario-driven seed: 3 facilities, 18 departments, 120 patients, ~640 appointments, ~520 consultations, 215 prescriptions, ~860 lab results, ~1,370 administrations, ~800 nursing notes, real PDF documents, notifications, access history and a valid audit chain. Guarded `pnpm db:reset`. |
| Dashboards showed counters only, no real charts | P1 | `GET /analytics/overview` and `/analytics/report`; hand-written SVG charts (area, grouped bars, stacked bar, sparklines) fed by real queries. |
| No patient directory, no doctor or nursing workspace | P1 | `GET /patients-directory` (server-side filters, pagination, facets), `/workspace/doctor`, `/workspace/nursing` (derived care tasks). |
| No public website | P1 | `apps/website`: 18 French-first sections, real desktop screenshots, product mockups in the app's own identity, working contact form. |
| Mobile patient, doctor and nurse experiences too similar; Ionicons and emoji glyphs | P1 | Separate doctor and nurse home screens and patient lists, patient health summary, onboarding, documents, notifications and preferences; Lucide icons throughout. |
| Generic visual language | P2 | IBM Plex Sans / Serif / Sans Arabic, teal–ink–sand tokens, no gradients or glows, data-dense components (tables, segmented filters, KPI strips). |
| Raw enum codes shown to users (audit actions, organisation types, statuses) | P2 | Translated labels in fr/en/ar with a readable fallback; translation checker reports 0 missing keys. |
| Assistant limited to medication questions | P2 | Terminology glossary, own lab results and documents, orientation (SAMU 141, Protection civile 15), appointment preparation; still never diagnoses or changes a dose. |
| Realtime race: a client could subscribe before authentication finished | P1 (bug) | Subscription now waits for the authentication promise (caught by a new test). |
| Mobile auto-lock applied to professionals only | P2 (bug) | Applies to every signed-in user after 2 minutes in the background. |

## Completed

- **Seed and reset:** deterministic PRNG; clinical coherence by scenario (hypertension, diabetes, heart failure, asthma, pneumonia, epilepsy, pregnancy, stroke…); no doses after discharge; realistic occupancy caps; Moroccan names; French data; NFC card tokens exported for the simulation wallet; three fictional website contact requests; `pnpm db:reset` refuses to run outside a local, demo-named, `DEMO_MODE=true`, non-production database.
- **API additions:** directory, analytics (no clinical content for administrators), doctor and nursing workspaces, timeline categories, notification preferences (SECURITY mandatory), audit category filter, public contact endpoint (throttled, honeypot, no medical data) and its platform-admin list.
- **Desktop:** role-routed dashboards (admin, doctor, nursing, front desk, platform); patients directory; consultations; services (rooms and beds); reports with CSV export; redesigned patient record (summary rail, trends, timeline by day and category); global search (Ctrl+K); staff search and role filter with confirmation; lab status filter; admissions discharge confirmation; audit log with readable actions, categories, patient links and integrity check; organisations with contact requests.
- **Mobile:** patient onboarding, home with health summary, reminders, quick actions and notifications; record with summary, prescriptions, results, documents, stays and categorised timeline; profile with language, notification preferences, consent, access history, devices and security; assistant with topics, sources, feedback and new conversation. Doctor: dashboard from `/workspace/doctor` (alerts, open consultations, schedule, inpatients, results to validate), patient search, lab requests, treatments tab. Nurse: care board from `/workspace/nursing` with task filters, assigned patients, bedside identification, five-checks administration with refusal and missed-dose reasons.
- **Website:** navigation, hero, problem, solution, patient app, professional app (doctor and nurse tabs), desktop platform (real screenshots), NFC/QR, centralised record, coordination, assistant, security and privacy (honest Law 09-08 / CNDP statement), three benefit groups, FAQ, contact, footer. Screenshots are regenerated with `pnpm --filter @s7etna/website screenshots`.

## Test status (actually executed)

Latest (9 November): API 75/75 · desktop 9/9 · packages 13/13. At the transformation (8 November): API 63/63 · desktop 9/9 · packages 12/12 · typecheck clean in every workspace · 0 missing translation keys · mobile Metro export OK · desktop and website production builds OK. Details in [TESTING](documentation/user-guides/TESTING.md).

## Known limitations and open items

- **Local demo database not reseeded after the last seed change.** The three fictional contact requests were added to `prisma/seed.ts` after the last reset; run `pnpm db:reset` to load them. The API tests use their own `*_test` database and are unaffected.
- **Mobile not rendered on a device or emulator.** The redesigned screens typecheck, bundle with Metro and were checked against the live API, but their on-screen layout is unverified.
- **Documents on mobile:** the list (title, type, date, size) is shown; opening the file is not implemented on mobile, and the screen says so. Files open from the desktop platform.
- **Push notifications** are configurable but not sent (no push service is configured).
- **Lab result validation** is desktop-only; the mobile app shows results and points to the desktop.
- **Hardware not validated:** no NFC reader, card or phone was available. Simulation and keyboard-wedge paths are tested; PC/SC and phone NFC are not.
- **Not yet run:** the Windows installer (`package:win`) and an Android APK build.
- **Electron in a sandboxed shell:** the window started only with `--no-sandbox` here (the tool's shell sandbox blocks Chromium's). Confirm the normal launch on a regular Windows session.
- **No Playwright UI tests yet;** desktop pages and the website were verified from real screenshots.
- Not implemented: TOTP MFA, push delivery, desktop card writing, a duplicate-reconciliation UI (the API exists), ClamAV integration (a hook with basic checks exists).
- The desktop renderer bundle is about 1 MB (no code splitting yet).
- Docker Desktop did not start on this machine; development used the local PostgreSQL 18 cluster on port 5433.
- No certification, regulatory approval, hospital integration or partnership is claimed anywhere in the product or the website.

## Architectural decisions

See [ARCHITECTURE](documentation/architecture/ARCHITECTURE.md#technology-decisions): hoisted pnpm with a single React 19.1; scrypt; peppered HMAC tokens; database-level guards (unique dose administration, immutable administrations, append-only audit); timeline written in the same transaction; realtime signals carry no data; AI external provider gated behind an explicit legal-review flag. New: analytics never return clinical content to administrators; nursing tasks are derived on read from the care plan rather than stored.

## Next steps

1. Run the app on an Android device and an iPhone; validate NFC hardware (ACR122U, NTAG215).
2. Build and smoke-test the Windows installer and the Android APK.
3. Add Playwright Electron tests for the demonstration scenes.
4. Open documents on mobile through a short-lived, audited download link.
5. Add TOTP MFA and push delivery.
6. Work through the pre-pilot items in [DEVELOPMENT_ROADMAP](documentation/user-guides/DEVELOPMENT_ROADMAP.md).
