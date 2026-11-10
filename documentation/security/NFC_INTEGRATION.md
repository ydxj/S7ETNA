# NFC integration

## What is on the card

One NDEF Text record: `s7n:1:<token>`, where `<token>` is 32 random bytes in base64url (43 characters). **Nothing else**: no name, Medical ID, blood group, allergies, phone or address. The server stores only `HMAC-SHA256(IDENTITY_TOKEN_PEPPER, "NFC:" + token)`.

Recommended media: NTAG215 or NTAG216 cards (ISO 14443-A, 504 or 888 bytes). Lock the tag after writing (make it read-only) to prevent rewriting.

## Lifecycle

| Action | Endpoint | Who |
|---|---|---|
| Issue (one active card per patient), optionally `requireActivation` | `POST /nfc/cards` | Reception (`nfc.issue`) |
| List | `GET /nfc/patients/:id/cards` | Reception |
| Revoke | `POST /nfc/cards/:id/revoke` | Reception (`nfc.revoke`) |
| Report lost | `POST /nfc/cards/:id/report-lost` | Reception, the patient (own card) |
| Replace (new token, same Medical ID), optionally `requireActivation` | `POST /nfc/cards/:id/replace` | Reception |
| Patient's cards and requests | `GET /me/nfc` | The patient |
| Activate a pending card by tapping it | `POST /me/nfc/activate` `{credential}` | The patient (own `PENDING` card only) |
| Request a new card / cancel | `POST /me/nfc/requests`, `POST /me/nfc/requests/:id/cancel` | The patient |
| Patient's card requests | `GET /nfc/patients/:id/requests` | Reception |
| Identify | `POST /patient-identity/resolve` `{credential}` | Any professional with `patient.identify` |

Card states: `PENDING` (issued, waiting for the patient to activate it), `ACTIVE`, `LOST`, `REVOKED`, `REPLACED`. Only an `ACTIVE` card identifies anyone: a pending card is rejected by `resolve` exactly like an unknown one.

The raw token is returned **once**, at issue or replacement, so it can be written to the card. A revoked, lost or replaced card is rejected immediately. All failures return the same `404 CREDENTIAL_NOT_RECOGNISED`, and resolution is rate limited.

**Activation by the patient (proof of possession).** When reception issues a card with `requireActivation`, the card stays `PENDING` and the patient is notified. The patient holds the card against their phone in the app; the app reads the token and sends it to `/me/nfc/activate`. The server activates the card only if the token's hash matches a `PENDING` card of *this* patient. A card of another patient, an active or revoked card, or a QR token all return the same `404 CARD_NOT_ACTIVATABLE`, and the attempt is audited (`NFC_CARD_ACTIVATION_FAILED`). Issuing a new card fulfils the patient's open request automatically and supersedes any card still pending.

**Possession is not permission.** Tapping a card only tells the server who the patient is. The access policy then decides, from the professional's role, care relationship and the patient's consent, what may be opened: a doctor from another organisation who reads the card gets the patient's identity but no record access (covered by `test/platform-nfc.e2e-spec.ts`).

## Desktop (Windows)

The hardware abstraction is in `apps/desktop/electron/nfc.ts`:

1. **PC/SC readers.** Supported: ACS ACR122U, ACS ACR1252U, HID Omnikey 5022 and 5427, Identiv uTrust 3700F. The main process uses the optional native module `nfc-pcsc` and reads NTAG user memory from page 4. To enable it:
   ```bash
   pnpm --filter @s7etna/desktop add nfc-pcsc
   ```
   ```bash
   pnpm --filter @s7etna/desktop exec electron-rebuild
   ```
   Without the module the app runs normally and shows "No reader detected".
2. **Keyboard-wedge readers.** Readers in keyboard-emulation mode, configured to output the NDEF text, work with no driver: the renderer recognises the fast `s7n:1:…⏎` sequence anywhere in the app.
3. **Simulation mode** (demos), labelled "Mode simulation NFC". Cards issued with `simulated: true` are kept in an encrypted local wallet (`safeStorage`) and can be "tapped". This is the only place a token is persisted outside a card, and it is limited to the demo machine.

Writing physical cards: write the payload with any NDEF writer (for example NXP TagWriter on Android) or extend the PC/SC provider with `reader.write(4, …)`. Writing from the desktop UI is on the roadmap.

## Mobile

`apps/mobile/src/lib/nfc.ts` uses `react-native-nfc-manager`, which requires a **development or production build** (the release APK, `expo run:android` or EAS), not Expo Go. One component, `src/components/NfcReader.tsx`, is shared by both uses:

- **Doctors and nurses** (Scanner tab): read the card, send the token to `/patient-identity/resolve`, show the patient and the access level granted by the server, then open the record, establish a care relationship, or (if permitted) start emergency access.
- **Patients** (Identité → Ma carte NFC): see every card and its state, activate a pending card by tapping it, report the active card lost, request and cancel a replacement.

The reader distinguishes four states and shows a specific message for each: `READY`, `DISABLED` (Android, with a button to open the NFC settings), `UNSUPPORTED` (no NFC hardware) and `NOT_IN_BUILD` (Expo Go, or a build without the module). In every non-ready state the app falls back to QR and Medical ID. Tag contents are parsed by `findNfcCredential` (`packages/validation`, unit-tested): only an `s7n:1:` record is accepted, and a QR token written onto a tag is ignored. A clearly labelled **simulation** field (paste the `s7n:1:…` payload shown at issuance) supports demonstrations without a card.

- **Android:** foreground NDEF reading on devices with NFC enabled; when NFC is off the app says so and opens the NFC settings.
- **iOS** (iPhone 7 and later): NDEF reading in a system-presented session after the user taps "Tap the card". Background tag reading is **not** used, so universal background scanning is not promised. Entitlement: `com.apple.developer.nfc.readersession.formats = NDEF`. Usage strings are in `app.json`.

## Verified hardware status

No physical reader, card or NFC phone was available while this build was made. The PC/SC and phone NFC paths (professional scanning and patient activation) are implemented against the libraries' documented APIs and included in the release APK, but have **not** been tested on hardware. Simulation, keyboard-wedge capture and the server-side lifecycle are covered by automated tests. Hardware validation is a pre-pilot task: see [DEVELOPMENT_ROADMAP](../user-guides/DEVELOPMENT_ROADMAP.md).
