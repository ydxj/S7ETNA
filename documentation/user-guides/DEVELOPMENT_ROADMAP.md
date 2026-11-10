# Development roadmap

## Done (hackathon build)

Foundation, authentication and identity, desktop app, medical record, mobile (patient and professional), multi-hospital model, emergency access and AI, plus automated tests and documentation. See [DEVELOPMENT_STATUS](../../DEVELOPMENT_STATUS.md) for the exact state and test results.

## Next: pre-pilot

1. **Hardware validation** of ACR122U/ACR1252U readers through `nfc-pcsc` and NTAG215 cards; desktop card writing; Android and iPhone NFC on real devices.
2. **TOTP multi-factor authentication** for professional accounts (the schema field already exists), and step-up authentication for prescribing.
3. **Push notifications** (Expo push and FCM) behind the existing notification service, with lock-screen-safe content; SMS reminders through a Moroccan provider.
4. **Dispensing (not planned as such):** dispensing and stock were removed with the Pharmacist role. They should only come back with a clearly defined role, workflow and owner.
5. **Laboratory:** HL7v2/FHIR interface to analysers and LIS, a laboratory biologist role for validation, and PDF report generation.
6. **Interoperability:** validate the FHIR mappings against national profiles once published, add Encounter, DiagnosticReport and DocumentReference, and SMART-on-FHIR read access.
7. **Identity reconciliation UI** on the admin desktop (the API exists), and merge reversal.
8. **Observability:** OpenTelemetry traces, metrics, and an audit-chain verification cron.
9. **Accessibility audit** (screen readers in Arabic and French), Darija voice prompts for the assistant, and large-text mode.
10. **AI:** red-team evaluation in Darija, Arabic, French and English; clinically reviewed fixed texts; legal approval before any external provider receives patient context.

## Later

AMO/CNSS insurance integration, telemedicine, a public-health dashboard on anonymised aggregates (with CNDP approval), and multi-country Medical ID prefixes.
