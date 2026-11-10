# Deployment

## Environments

| Environment | Data | Demo login | Notes |
|---|---|---|---|
| Development | Synthetic seed | On | `DEMO_MODE=true` |
| Demonstration | Synthetic seed | On | Never real data; reset with `pnpm db:reset` |
| Staging / pilot | Synthetic or legally approved data | **Off** | Requires the legal checklist in [SECURITY](../security/SECURITY.md) |
| Production | Real | Forced off (`NODE_ENV=production`) | Not covered by the hackathon build |

## Environment variables (API)

See `.env.example`. The essentials are `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` and `IDENTITY_TOKEN_PEPPER` (each at least 32 random characters, different per environment, stored in a secret manager), `CORS_ORIGINS`, `DEMO_MODE`, `DOCUMENT_STORAGE_DIR`, `AI_PROVIDER` and `AI_ALLOW_EXTERNAL_PHI`. Rotating `IDENTITY_TOKEN_PEPPER` invalidates every NFC card and QR code, so plan a re-issue.

## API with Docker

```bash
docker build -f infrastructure/docker/api.Dockerfile -t s7etna-api .
```

```bash
docker compose --profile full up -d
```

The container applies migrations on start. Put it behind a TLS-terminating reverse proxy (HTTPS only, HSTS) and forward `X-Forwarded-For` (the app sets `trust proxy` to 1).

## Desktop (Windows installer)

```bash
pnpm --filter @s7etna/desktop package:win
```

This produces an NSIS installer in `apps/desktop/release/`. Set `S7ETNA_API_URL` for the target environment (the default is `http://localhost:4000`). Code-sign the installer before distribution (an EV certificate is recommended to avoid SmartScreen warnings). The packaging step was not run in this environment; see [DEVELOPMENT_STATUS](../../DEVELOPMENT_STATUS.md).

## Mobile (Android)

```bash
pnpm --filter @s7etna/mobile build:android
```

This uses EAS (`eas.json`, profile `preview`, APK). NFC requires this development or production build; Expo Go does not include the NFC module. For a local build:

```bash
pnpm --filter @s7etna/mobile android
```

That needs the Android SDK and JDK 17. Set `EXPO_PUBLIC_API_URL` per profile.

## Before any real deployment

- Complete the Law 09-08 / CNDP checklist in [SECURITY](../security/SECURITY.md), including health-data hosting and cross-border analysis.
- Use managed PostgreSQL with encryption at rest, point-in-time recovery, tested restores and least-privilege database roles. The application role needs no TRUNCATE or trigger privileges on `audit_logs`.
- Use object storage with server-side encryption for documents, and ClamAV in the upload path.
- Move rate-limit storage to Redis when running more than one API instance.
- Run an independent penetration test, dependency and SBOM review, and logging and monitoring with alerting on `REFRESH_TOKEN_REUSE`, `EMERGENCY_ACCESS_GRANTED` and `IDENTIFICATION_FAILED` spikes.
- Validate NFC hardware, put clinical governance in place, train staff, and have a downtime procedure (paper fallback).
