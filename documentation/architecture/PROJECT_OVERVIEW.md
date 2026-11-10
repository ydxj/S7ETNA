# S7ETNA — Project overview

## The problem

In Morocco a patient typically has a separate file at every hospital or clinic they visit. Allergies, chronic conditions and current treatments are re-collected verbally at each visit. They are often lost between institutions, and are hard to obtain when the patient cannot speak.

## The proposition

1. **One permanent Medical ID** (`S7-MA-XXXXXXXX`) per person. It never changes, does not belong to a hospital, and carries a check character that catches transcription errors.
2. **Identification without exposure.** An NFC card or a rotating QR code holds only a random token. A lost card reveals nothing and is revoked in one click. Its replacement keeps the same identity and history.
3. **Authorization in one place.** The backend's access policy combines role, care relationship, patient consent and emergency access. Frontends never decide.
4. **A longitudinal record** in structured form: consultations, diagnoses, allergies (with provenance: verified, imported or patient-reported), prescriptions, the medication administration record, vitals, laboratory, admissions and discharge. Everything is on one chronological timeline. Nothing is silently overwritten.
5. **Bedside mobility.** A nurse walks to the patient, taps the card on her phone, checks the five rights and records the dose. The doctor sees it on the desktop seconds later.
6. **A patient app** with the identity card and QR, the record, reminders, appointments, consent management, the access history ("who looked at my file") and an assistant that explains, never prescribes.

## Users and what they get

| Role | Primary surface | Highlights |
|---|---|---|
| Receptionist | Desktop | Duplicate-aware registration, Medical ID assignment, NFC issuance and revocation, appointments, admissions, discharge |
| Doctor | Desktop and mobile | NFC/QR identification, record review, consultations, diagnoses, prescriptions with allergy checks, lab requests, discharge summary, emergency access |
| Nurse | Mobile and desktop | Worklist of due doses, five-rights administration with concurrency protection, vitals, nursing notes |
| Laboratory | Desktop | Worklist, status transitions, result entry; publication requires validation by a second professional |
| Hospital admin | Desktop | Staff and roles, departments and beds, audit log, emergency-access review; no clinical data by role alone |
| Platform admin | Desktop | Organisations, hospital creation and editing (type, address, contacts, status), platform health; no clinical data |
| Patient | Mobile | Medical ID and QR, NFC card status, activation by tap, loss report and replacement request, record, reminders, appointments, consents, access history, AI assistant |

The Pharmacist role was removed from the ecosystem (November 2026), together with dispensing and stock management, which depended on it. Prescribing, nurse administration, schedules, safety checks, history and patient reminders are unchanged.

## Multi-institution model

Organisations (university hospitals, public groups, private clinics) own hospitals, and hospitals own departments, rooms and beds. Records carry the organisation that created them. A professional sees records from their own organisation for patients they have a care relationship with. Records from other organisations require the patient's network-sharing consent. The seed demonstrates this across Oujda, Casablanca and Rabat.

## What this is not

S7ETNA is a hackathon-grade, end-to-end working system built on synthetic data. It is not a certified medical device and makes no claim of HL7 FHIR conformance (it provides reference mappings). It has not yet completed the legal, clinical-governance and security reviews a real deployment requires.
