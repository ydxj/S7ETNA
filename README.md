# S7ETNA — صحتنا

**One Identity. One Connected Healthcare Ecosystem.**
*Une identité médicale. Un écosystème de santé connecté. — هوية طبية واحدة، ومنظومة صحية متكاملة.*

S7ETNA gives every patient a permanent Medical ID recognised across participating Moroccan healthcare institutions, and connects reception, doctors, nurses, laboratories and administrators around one longitudinal record. Patients are identified by an NFC card or a rotating QR code, which only identify them. Access is always decided by the backend: role, care relationship, patient consent and audited emergency access.

> **Synthetic data only.** Every person, record and identifier in this repository is fictional. Never load real patient data into a development or demonstration environment. A hackathon-ready build is **not** a production-ready clinical system (see [DEPLOYMENT](documentation/user-guides/DEPLOYMENT.md)).

## Repository

```
apps/api        NestJS + Prisma + PostgreSQL — REST /api/v1, WebSocket change signals, OpenAPI
apps/desktop    Electron + React + Vite + Tailwind — Windows app for healthcare institutions
apps/mobile     Expo (React Native) — patient app + professional (doctor/nurse) app in one
apps/website    Vite + React — public French-first product website (port 5174)
packages/       shared-types (roles & permission matrix), validation, api-client, i18n (fr/ar/en),
                design-system (tokens + logo geometry), shared-utilities (Morocco time zone, formatting)
infrastructure/ docker, database backups, deployment notes
documentation/  architecture, security, api, user guides
```

## Quick start (Windows, development)

Prerequisites: Node.js 20 or later, pnpm 10, PostgreSQL 16 or later (Docker or local).

```bash
pnpm install
```

Database, with Docker:

```bash
docker compose up -d postgres
```

Or a project-local cluster on port 5433 using an installed PostgreSQL (no admin rights needed):

```bash
bash scripts/local-db.sh start
```

API: copy `.env.example` to `apps/api/.env` (use port 5432 in `DATABASE_URL` with Docker), then run in order:

```bash
pnpm build:packages
```

```bash
pnpm --filter @s7etna/api prisma:migrate
```

```bash
pnpm --filter @s7etna/api seed
```

The seed builds a large, interconnected and **entirely fictional** demonstration environment (3 facilities, 18 departments, 120 patients, about 640 appointments, 520 consultations, 215 prescriptions, 860 lab results, 1,370 medication administrations, 800 nursing notes, real PDF documents, notifications and a valid audit chain). It is deterministic: the same seed always produces the same data.

```bash
pnpm --filter @s7etna/api dev
```

The API listens on `http://localhost:4000`, with OpenAPI docs at `http://localhost:4000/api/docs`.

Desktop app (Electron window with hot reload):

```bash
pnpm desktop:dev
```

Public website at `http://localhost:5174`. Its contact form posts to `VITE_API_URL` (default `http://localhost:4000/api/v1`); the API's `CORS_ORIGINS` must include the website's origin (the example `.env` already lists `http://localhost:5174`).

```bash
pnpm --filter @s7etna/website dev
```

Mobile app (Expo; NFC needs a development build, QR works in Expo Go):

```bash
pnpm mobile:start
```

On a physical phone, set `EXPO_PUBLIC_API_URL` to your computer's LAN address (for example `http://192.168.1.20:4000`). The Android emulator uses `http://10.0.2.2:4000` by default.

## Demo accounts (synthetic environment only)

All demo accounts use the password `S7etna-Demo-2026`. The one-click demo login exists only when `DEMO_MODE=true` and is always disabled when `NODE_ENV=production`. The other seeded staff members (they appear in staff lists, schedules and the timeline) share the same password and sign in with their `@….demo` e-mail address.

| Username | Role | Person | Facility |
|---|---|---|---|
| `platform` | Platform administrator (organisations, hospitals: **Hôpitaux → Ajouter un hôpital**) | Équipe Plateforme | S7ETNA (no clinical access) |
| `admin` | Hospital administrator | Rachid Fassi | CHU Mohammed VI, Oujda |
| `admin-casa` | Hospital administrator | Loubna Kettani | Clinique Atlas Maârif, Casablanca |
| `admin-rabat` | Hospital administrator | Driss Naciri | Hôpital Ibn Sina, Rabat |
| `doctor` | Cardiologist | Dr Karim El Mansouri | CHU Oujda, Cardiology |
| `doctor-mi` | Internist | Dr Imane Berrada | CHU Oujda, Internal medicine |
| `doctor-peds` | Paediatrician | Dr Nabil Cherkaoui | CHU Oujda, Paediatrics |
| `emergency` | Emergency physician | Dr Yassine Chraibi | CHU Oujda, Emergency |
| `doctor-casa` | General practitioner | Dr Leila Tazi | Clinique Atlas, Casablanca |
| `doctor-rabat` | Pulmonologist | Dr Mehdi Alaoui | Hôpital Ibn Sina, Rabat |
| `nurse` | Nurse | Nadia Ouazzani | CHU Oujda, Cardiology |
| `nurse-mi` | Nurse | Houda Ziani | CHU Oujda, Internal medicine |
| `reception` | Receptionist | Salma Bennani | CHU Oujda |
| `reception-casa` | Receptionist | Ghita Alaoui | Clinique Atlas, Casablanca |
| `lab` | Laboratory technician | Hajar Saidi | CHU Oujda |
| `patient` | Patient (asthma, hypothyroidism; penicillin and peanut allergies) | Fatima Zahra El Idrissi | Mobile app, followed in Casablanca |
| `patient-ahmed` | Patient (currently hospitalised, heart failure) | Ahmed Benjelloun | Mobile app, CHU Oujda Cardiology |

Demo NFC card tokens (for the desktop simulation wallet and keyboard-wedge tests) are exported by the seed to `apps/api/storage/demo-credentials/nfc-cards.json` (git-ignored).

## Common commands

| Task | Command |
|---|---|
| Typecheck everything | `pnpm typecheck` |
| All tests | `pnpm test` |
| API tests (unit + end-to-end on a throwaway `*_test` database) | `pnpm --filter @s7etna/api test` |
| Reset and repopulate the demo database (destroys local demo data; refuses to run unless `DEMO_MODE=true`, `NODE_ENV` is not production, the host is local and the database is named `s7etna`, `s7etna_demo` or `*_test`) | `pnpm db:reset` |
| Retake the website screenshots from the running desktop app (API and renderer must be running) | `pnpm --filter @s7etna/website screenshots` |
| Find untranslated keys | `node scripts/i18n-missing.mjs apps/desktop/src` |
| Windows installer | `pnpm --filter @s7etna/desktop package:win` |
| Android build | `pnpm --filter @s7etna/mobile build:android` (EAS) |

## Documentation

- [Project overview](documentation/architecture/PROJECT_OVERVIEW.md)
- [Architecture](documentation/architecture/ARCHITECTURE.md), [Database design](documentation/architecture/DATABASE_DESIGN.md)
- [Security and privacy](documentation/security/SECURITY.md), [NFC integration](documentation/security/NFC_INTEGRATION.md), [QR identification](documentation/security/QR_IDENTIFICATION.md), [AI safety](documentation/security/AI_SAFETY.md)
- [API](documentation/api/API_DOCUMENTATION.md)
- [Demonstration guide](documentation/user-guides/DEMONSTRATION_GUIDE.md), [Testing](documentation/user-guides/TESTING.md), [Deployment](documentation/user-guides/DEPLOYMENT.md), [Roadmap](documentation/user-guides/DEVELOPMENT_ROADMAP.md)
- [Development status](DEVELOPMENT_STATUS.md)
