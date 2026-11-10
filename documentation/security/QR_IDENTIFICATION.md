# QR identification

The patient app shows a QR code on the identity screen, one tap from home.

- **Payload:** `s7q:1:<token>`, a 256-bit random base64url token. It does **not** encode the Medical ID or any personal data. The Medical ID is printed in text next to the code for human reading only.
- **Lifetime:** 300 seconds by default (`QR_CREDENTIAL_TTL_SECONDS`). The app shows a countdown and rotates the code automatically. Issuing a new code revokes earlier unexpired codes.
- **Revocation:** `POST /qr/credentials/revoke-all`, plus automatic revocation when identities are merged.
- **Storage:** only `HMAC(pepper, "QR:" + token)` is stored, with its expiry and a use counter.
- **Validation:** `POST /patient-identity/resolve {credential}` checks prefix and length, looks up the hash, and rejects revoked or expired codes with the same 404 as unknown ones. It returns identity and an access decision, never the record.
- **Screen capture** is blocked on the identity screen (`expo-screen-capture`).

## Scanning

| Device | How |
|---|---|
| Desktop webcam | `QrCamera` (jsQR, decoded locally in the renderer, frames never leave the device) |
| USB or handheld QR scanner (keyboard mode) | Recognised anywhere in the desktop app by the wedge capture |
| Android or iOS professional app | `expo-camera` barcode scanning on the Scanner tab |

NFC and QR credentials resolve to the same permanent patient through the same service, so a merged identity redirects to the surviving Medical ID.

## Offline note

The QR needs a connection to be issued. If the phone is offline, the last code remains valid until it expires. After that, the patient can give their Medical ID, which an authorised professional can search for directly.
