# Security and privacy

Security is enforced on the server. Clients only shape navigation; every sensitive endpoint authorises independently.

## Authentication

- Passwords are hashed with scrypt (N=16384, r=8, p=1, 64-byte key, per-user salt). The policy requires at least 10 characters with upper case, lower case and a digit.
- Unknown accounts are checked against a dummy hash so login timing does not reveal which accounts exist. Five failed attempts lock the account for 15 minutes (HTTP 423).
- Access tokens are JWTs that live 15 minutes and carry the role, the active hospital membership and the session family. Refresh tokens are 384-bit random values; only their SHA-256 is stored, they live 7 days, and they **rotate** on every use. Presenting a refresh token that was already rotated (a replay) revokes the whole session family and disconnects that user's sockets.
- On every request the principal is reloaded from the database: a disabled account, a revoked session (logout), a deactivated membership or a suspended organisation takes effect immediately, not when the token expires.
- Logout revokes the session family. The desktop and mobile clients clear all cached data. The desktop logs out after 15 minutes of inactivity; professional mobile sessions lock after 2 minutes in the background and require biometrics to resume.
- Sensitive actions (emergency access) require a fresh password confirmation, which yields a 5-minute re-authentication token bound to the user and session.
- Mobile devices are registered at login and can be revoked by the user. A revoked device cannot refresh its session.
- Password reset uses single-use, 30-minute tokens. The response is identical whether or not the account exists, and a reset revokes all sessions.
- Multi-factor authentication (TOTP) has a schema field but is not yet implemented; it is on the roadmap.

## Authorization

- The permission matrix is defined once in `packages/shared-types` and seeded into `roles`, `permissions` and `role_permissions`. `PermissionsGuard` enforces `@RequirePermissions`.
- `AccessPolicyService` evaluates every patient-scoped access:
  - Patients see only their own record.
  - Hospital and platform administrators get no patient-record access by role alone.
  - Professionals need a care relationship between the patient and their organisation (created at registration, booking, check-in or admission, or an audited in-person care episode after NFC/QR identification), or an explicit access grant, or an active emergency session.
  - The role then sets the depth: administrative (reception, laboratory) or clinical (doctors, nurses). Confidential notes require a separate permission.
  - Records created by other organisations are visible only with the patient's network-sharing consent. The patient can withdraw it at any time from the app.
  - Suspended organisations lose all access.
- Free-text patient search is limited to patients already known to the caller's organisation. Search by full Medical ID works across the network, but returns identity plus an access decision, never the record.
- Administrative timelines exclude clinical events. Unvalidated laboratory values are hidden from everyone except the laboratory worklist.

## Identification credentials

See [NFC_INTEGRATION](NFC_INTEGRATION.md) and [QR_IDENTIFICATION](QR_IDENTIFICATION.md). Tokens carry 256 bits of randomness and are stored only as peppered HMACs. Resolution is rate limited (30 per minute per client), and every failure returns the same response so tokens cannot be enumerated. Every identification is audited.

## Emergency access

Emergency access requires the emergency permission (nurses additionally need an account enabled for emergencies), password re-authentication, a reason and a justification of at least 15 characters. A session expires after 60 minutes. The emergency summary includes data from all institutions, under the vital-interest basis, with every item labelled by its verification status and a blood-group disclaimer. Each grant notifies the patient and the facility's administrators. More than 3 grants in 24 hours flags the user for abuse review, and the review queue prevents self-review.

## Data protection

- Helmet security headers, a strict CORS allow-list (native clients send no Origin header), a global validation pipe with `whitelist` and `forbidNonWhitelisted`, and Prisma parameterised queries. The only raw SQL is parameterised tagged templates.
- Error responses never include stack traces or SQL. Every error carries a correlation ID for support.
- Structured access logs record method, path, status, duration and correlation ID only, never bodies or query strings.
- Uploads are capped at 10 MB and identified by magic bytes (PDF, PNG, JPEG only). The scan hook rejects the EICAR signature and PDFs with embedded JavaScript, launch actions or embedded files. A SHA-256 is stored and verified on download, and downloads are sent with `Cache-Control: no-store` and `nosniff`. **Production:** route uploads through ClamAV (`clamd INSTREAM`) before persisting, and use S3-compatible storage with server-side encryption.
- Desktop: context isolation, sandboxed renderer, no Node integration, a restricted preload bridge (allow-listed keys and channels), a strict Content-Security-Policy, blocked navigation, popups and webviews, and a camera-only permission handler. Refresh tokens are encrypted with Electron `safeStorage` (DPAPI on Windows) and are never written in clear.
- Mobile: refresh token in the Keychain or Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`), no medical data persisted, an in-memory query cache cleared on logout and lock, screen-capture prevention on identity and patient screens, and clinical writes never queued offline.
- Notifications are lock-screen safe: generic text, no diagnoses or medications.
- Secrets are read from the environment, validated at startup (at least 32 characters), and placeholder values are refused in production. Demo login is forced off in production.

## Audit

Append-only and hash-chained (see [DATABASE_DESIGN](../architecture/DATABASE_DESIGN.md)). The audit log records successful and failed logins, record access (by section), creation, amendment and export, prescriptions, administrations, NFC issue, revoke and replace, QR and NFC identification, emergency access and review, permission and staff changes, and administrative actions. `GET /api/v1/audit/verify` recomputes the chain, and the desktop audit screen exposes it.

## Moroccan legal framework: required before real deployment

Technical controls do not by themselves establish compliance with **Law 09-08** on the protection of personal data or with **CNDP** requirements. Before any real deployment, at least the following must be validated:

1. CNDP declaration and authorisation for the processing of health data (sensitive data), including prior authorisation where required.
2. A documented legal basis for each purpose: care, the emergency vital-interest exception, statistics, and the AI assistant.
3. A consent model reviewed by counsel (network sharing, AI context), plus the information notice shown to patients in Arabic and French.
4. Health-data hosting: in-country hosting or approved conditions; cross-border transfer analysis (CNDP authorisation) for any cloud, AI or e-mail provider.
5. Data-processing agreements with every processor; retention periods per record type; data-subject rights workflows (access, rectification, opposition).
6. Clinical governance: who may verify information, the amendment policy, and the emergency-access review process.
7. An independent penetration test, a threat model review, and a dependency and SBOM audit.
8. Incident response and CNDP breach-notification procedures.

The development and demonstration environments must contain **synthetic data only**.
