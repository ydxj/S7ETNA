# Architecture

```mermaid
flowchart LR
  subgraph Clients
    D[Desktop · Electron/React<br/>reception · doctors · nurses · lab · admin · platform]
    M[Mobile · Expo/React Native<br/>patient app + professional app]
    S[Public website · Vite/React<br/>no patient data]
  end
  S -- POST /public/contact only --> A
  subgraph Readers
    N1[USB PC/SC NFC reader] --> D
    N2[USB QR / keyboard-wedge scanner] --> D
    W[Webcam · jsQR] --> D
    P[Phone NFC · camera QR] --> M
  end
  D -- HTTPS REST /api/v1 + JWT --> A
  M -- HTTPS REST /api/v1 + JWT --> A
  D -. WebSocket change signals .-> A
  M -. WebSocket change signals .-> A
  subgraph Backend
    A[NestJS API<br/>guards · access policy · services]
    A --> DB[(PostgreSQL<br/>Prisma migrations<br/>append-only audit chain)]
    A --> FS[(Document storage<br/>local driver, S3/MinIO-ready)]
    A --> AI[AI provider layer<br/>mock · Claude via SDK, gated]
  end
```

## Principles and where they are enforced

| Principle | Where it lives |
|---|---|
| One permanent identity | `patients.medicalId` (unique, CHECK on format), checksum in `packages/validation`, duplicate detection in `PatientsService.findDuplicateCandidates`, reviewed merge in `resolveDuplicate` |
| Identification is not authorization | `IdentityService.resolve` returns who the patient is; `AccessPolicyService.evaluate` decides what the caller may see |
| The backend is the only authority | Global `JwtAuthGuard` and `PermissionsGuard`; every patient endpoint calls `policy.assert()` |
| Nothing is silently overwritten | Amendments create a new version (`supersedesId`); medication administrations are immutable (database trigger) |
| Every action is attributable | `authorId`, `nurseId` and `prescriberId` on clinical rows; hash-chained `audit_logs` |
| Tenant isolation | `organizationId` on tenant data; `orgFilter()` applies consent-aware visibility |

## Backend modules (`apps/api/src`)

- `auth`: login, demo login (non-production only), refresh-token rotation with reuse detection, logout, re-authentication tokens for sensitive actions, password reset, device registration. `AuthContextResolver` reloads the principal from the database on every request, so revocation takes effect immediately.
- `access`: `AccessPolicyService`, the single place where patient access is decided (levels `NONE`, `ADMINISTRATIVE`, `CLINICAL`, `EMERGENCY`, `SELF`).
- `patients`: registration with duplicate review, search (Medical ID globally, names only within the caller's organisation), summary, care relationships, identity reconciliation, mobile account activation.
- `identity`: NFC card lifecycle, rotating QR credentials, and the single `/patient-identity/resolve` endpoint.
- `clinical/records`: allergies, conditions, consultations (optimistic versioning for desktop-to-mobile continuity), diagnoses, clinical and nursing notes, amendments and version history.
- `clinical/medication`: catalogue, decision-support warnings (allergy classes, duplicate therapy), prescriptions with Morocco-time dose scheduling, five-rights administration with row locks and a unique constraint, vital signs with plausibility ranges.
- `laboratory`, `hospital` (departments, rooms and beds, admissions and discharge, appointments, staff, dashboard), `emergency`, `me` (patient self-service), `notifications`, `documents`, `ai`, `platform`, `fhir` (read-only R4 mappings), `audit`, `timeline`, `realtime`.
- `analytics`: the patient directory (server-side filters and pagination; clinical alert counts only for clinical roles), facility and platform analytics (aggregates only, no clinical content), the doctor workspace, and the nursing workspace whose care tasks are derived on read from scheduled doses, vital-sign age, requested samples and handover age. Also notification preferences.
- `platform`: organisations and facility management. Creating and editing hospitals needs `platform.hospital.manage`, which only the platform administrator role holds; hospital administrators keep facility-level permissions (staff, departments, beds). Edits use optimistic concurrency, a hospital with staff or activity cannot be moved to another organisation, and a suspended or closed facility blocks its staff at the request-context level while keeping every record.
- `identity` (NFC, patient side): `/me/nfc` lets patients see every card, activate a `PENDING` card by tapping it on their phone (proof of possession, verified by the server against the token hash), report a card lost and request a replacement. Activation, loss and requests are audited; tokens are never returned after issuance.
- `platform/contact`: the public website's contact endpoint (throttled, honeypot, no medical data) and the platform administrator's list of requests.

The public website (`apps/website`) is a static Vite build. It shares the design tokens and the logo geometry, embeds real screenshots of the desktop app taken with `scripts/capture.cjs`, and talks to the API only through `POST /public/contact`.

## Desktop and mobile synchronisation

All writes go through the REST API in transactions. A timeline event is written in the same transaction as the record it describes. After commit, the realtime gateway emits a `patient:changed` signal to the patient's room, which only authorised sockets can join. Clients then invalidate and re-fetch through the API, so no clinical data travels over the socket. Lost updates on shared records (consultations, lab orders, doses, beds) are prevented with version columns or `SELECT … FOR UPDATE`.

## Hardware abstraction

The desktop main process hosts an `NfcProvider` interface (`apps/desktop/electron/nfc.ts`), and its PC/SC provider loads the optional native `nfc-pcsc` module lazily. Keyboard-wedge NFC readers and USB QR scanners are handled in the renderer by `useWedgeScanner`. A clearly labelled simulation wallet supports demos without hardware. Every path produces the same `s7n:1:<token>` string and calls the same resolve endpoint. Mobile uses `react-native-nfc-manager` (development build) and `expo-camera` barcode scanning. Details are in [NFC_INTEGRATION](../security/NFC_INTEGRATION.md).

## Technology decisions

| Decision | Rationale |
|---|---|
| pnpm workspaces with `node-linker=hoisted` | Metro (React Native) requires a hoisted layout; desktop and mobile share one React version (19.1) |
| Shared packages compiled to CommonJS | Consumable unchanged by Nest (tsc), Vite and Metro |
| scrypt for passwords | Memory-hard and built into Node, so there is no native addon to ship on Windows |
| Peppered HMAC-SHA256 for NFC/QR tokens and national IDs | Exact-match lookup without storing secrets; a database leak alone cannot be brute-forced |
| In-memory rate limiting (Nest Throttler) | Sufficient for a single instance. Redis-backed storage is the documented step for horizontal scaling; Redis is not added until needed |
| Local document storage driver | Interface-compatible with S3/MinIO; uploads are identified by magic bytes and scanned |
| socket.io for change signals only | Simple reconnection on poor hospital networks; no patient data on the socket |
| Tailwind with shadcn-style primitives written in the repo | Full control over the visual identity without pulling in Radix for a dozen components |
