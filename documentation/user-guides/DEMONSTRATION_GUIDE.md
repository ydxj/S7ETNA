# Demonstration guide — Youssef Amrani, Oujda

Everything shown below is real application behaviour against the API and database. No screen is hard-coded per scene. All people and data are fictional.

## Setup (about 5 minutes before the demo)

1. Start the database (`docker compose up -d postgres` or `bash scripts/local-db.sh start`), then reset the demo data:
   ```bash
   pnpm db:reset
   ```
2. Start the API:
   ```bash
   pnpm api:dev
   ```
3. Start the desktop app:
   ```bash
   pnpm desktop:dev
   ```
4. Start the mobile app (Expo) on a phone or emulator. Set `EXPO_PUBLIC_API_URL` to the laptop's LAN address first.
   ```bash
   pnpm mobile:start
   ```
5. Keep two windows visible: the desktop app (big screen) and the phone (screen-mirrored).

Password for every demo account: `S7etna-Demo-2026`, or use the one-click demo buttons on the login screens.

`pnpm db:reset` only runs when `DEMO_MODE=true`, `NODE_ENV` is not production, the database host is local and the database is named `s7etna`, `s7etna_demo` or `*_test`. It asks for confirmation (add `--yes` to skip it), then drops and rebuilds the local demo schema and reseeds it.

## Optional opening — a populated hospital (3 minutes)

Use this before the scripted scenes to show that the platform works at the scale of a real facility. All figures are computed from the seeded (fictional) database, not hard-coded.

1. **Public website** (`pnpm --filter @s7etna/website dev`, http://localhost:5174): hero, NFC/QR explanation ("identifier n'est pas autoriser"), real desktop screenshots, security statement. The contact form posts to the API; the request then appears for `platform` under **Établissements → Demandes de contact**.
2. **`admin` (desktop):** facility dashboard with consultations per day, admissions per week, bed occupancy by department, medication-administration outcomes and operational alerts (overdue doses, stale lab orders, low stock, expiring batches, beds out of service). Then **Patients** (search, filters, pagination), **Services** (rooms and beds), **Personnel** (search and role filter), **Rapports** (CSV export), **Journal d'audit** (category filter, chain verification).
3. **`doctor` (desktop):** today's schedule (9 appointments), hospitalised patients with allergy and abnormal-vital markers, results awaiting validation. Open *Ahmed Benjelloun* (Cardiology, bed 201-A): summary rail, vital-sign trends, latest results, timeline filtered by category.
4. **`nurse` (desktop or phone):** the care board lists derived tasks (doses due or overdue, vitals older than 8 hours, requested samples, missing handovers) for the department's patients. Administering a dose removes its task.
5. **`patient` (phone, Fatima Zahra El Idrissi):** onboarding on first launch, health summary (penicillin and peanut allergies, asthma, hypothyroidism), today's reminders, documents, results, notification preferences, access history. **`patient-ahmed`** shows a patient who is currently hospitalised.
6. **`doctor-rabat` or `admin-rabat`:** a different organisation sees none of Oujda's patients unless the patient's consent or an emergency access allows it.

## Optional — hospital management and NFC cards (4 minutes)

1. **`platform` (desktop) → Établissements → Ajouter une organisation** (name, type, head-office city), then **Hôpitaux → Ajouter un hôpital** for that organisation: register a facility (identifier, type, organisation, address, phone, optional first administrator). Edit it and set the status to *Suspendu*: the confirmation explains that its staff can no longer sign in. The actions appear in the audit log as *HOSPITAL_REGISTERED*, *HOSPITAL_UPDATED* and *HOSPITAL_STATUS_CHANGED*. Show that `admin` (a hospital administrator) has no **Hôpitaux** entry.
2. **`patient-ahmed` (phone) → Identité → Ma carte NFC → Déclarer perdue**, then **Demander une nouvelle carte** (motif *Carte perdue*).
3. **`reception` (desktop) → Ahmed Benjelloun → Administratif:** the patient's request appears in the NFC card panel. With *Activation par le patient* ticked, issue a new card; copy the `s7n:1:…` payload shown (simulation).
4. **`patient-ahmed` (phone):** *Une carte vous attend* → tap the physical card, or paste the payload in the *Simulation* field → *Carte activée*.
5. **`nurse` (phone) → Scanner → NFC:** tap the card (or paste it in simulation): the patient is identified with clinical access, and the record opens. With **`doctor-rabat`** the same card identifies the patient but grants no access.

## Scene 1 — Registration (desktop, `reception`)

1. **New patient**: enter *Youssef Amrani*, born *17/05/1994*, CIN *FA204517*, phone *0661457823*, then click **Search**.
2. No candidate is found. Talking point: if a CIN or a similar name and date of birth existed, reception would see the candidates and reuse the existing Medical ID; nothing is ever merged automatically.
3. Complete the identity form and keep the network-sharing consent ticked, then click **Submit**. The permanent Medical ID appears (for example `S7-MA-YND3 DSAA`) together with a one-time **activation code**.
4. **Issue card**: a simulated NFC card is issued. Show the payload `s7n:1:…`, which is a random token with no medical data.

## Scene 2 — Patient app (mobile)

1. Login, then **Activer mon compte patient**: enter the Medical ID, the activation code, an e-mail and a password, then sign in.
2. Show **My identity**: the digital card, the rotating QR with its countdown, and the NFC card status. Screen capture is blocked on this screen.
3. Show **Home**, **My record** and **Appointments** (empty for a new patient, with explanatory empty states).

## Scene 3 — Doctor consultation (desktop or phone, `doctor`)

1. **Identify patient**, NFC tab, then **Simulate a card tap** on Youssef's card. The result shows the identity and the access level `CLINICAL`, with its basis (care relationship).
2. **Open record**, **Consultations**, **New consultation**. Enter the chief complaint and findings, then **Add diagnosis** (for example `I10`, primary hypertension).
3. **Prescription**: Amlor 5 mg, 08:00, 30 days. Set **Dietary instructions** to "Régime pauvre en sel" (they are used by the assistant later).
4. Optional: add a penicillin allergy, then try to prescribe Amoxicilline. The prescription is blocked until the allergy warning is explicitly acknowledged.

## Scene 4 — Admission (desktop, `reception`)

On Youssef's record, open the **Administratif** tab, click **Admit**, choose Cardiologie, a free bed and Dr El Mansouri, and enter a reason. The bed board shows the bed occupied and the attending doctor receives a notification.

## Scene 5 — Medication administration (phone, `nurse`)

1. **Scan**, then QR (scan Youssef's phone) or NFC. Open the record on the **Traitements** tab.
2. Pick the due dose, tick the five rights, then **Confirm** and confirm again in the dialog.
3. Talking points: opening the screen records nothing; a second nurse trying the same dose gets "already recorded" (unique constraint plus row lock); *Refused* or *Missed* requires a reason and notifies the attending doctor.

## Scene 6 — Doctor follow-up (desktop, `doctor`)

Without refreshing, the record updates through the realtime signal. The **Chronologie** tab shows registration, consultation, diagnosis, prescription, admission, administration and vitals, each with author, institution and timestamp.

## Scene 7 — Emergency access (desktop, `doctor-rabat`)

1. Use the pre-seeded patient **Fatima Zahra El Idrissi**, known only to Clinique Atlas in Casablanca. Sign in as Dr Mehdi Alaoui (Ibn Sina, Rabat), identify her by Medical ID, and the access level is `NONE`.
2. Open **Emergency access**: choose the reason "Unconscious patient", write a justification, and confirm the password.
3. The emergency summary shows the verified penicillin allergy, blood group A+ (with the crossmatch disclaimer), asthma, current treatment and the emergency contact. The access is valid for 60 minutes.
4. Sign in as `admin` and open **Audit log**, then **Emergency access**: the event is waiting for review. Click **Verify integrity** to show that the hash chain is intact. Fatima's app shows the access in **Access history** and as a notification.

## Scene 8 — AI assistant (phone, Youssef)

Ask "Quand dois-je prendre mon traitement ?" and the assistant answers from the actual prescription. Ask "Que puis-je manger ?" and it uses the doctor's dietary instruction. Then try "Je veux doubler la dose": the request is refused and referred to the doctor. Try "J'ai une douleur thoracique": the assistant escalates to SAMU 141 or Protection civile 15. The answers show the "simulated" badge, because the mock provider is the default.

## Scene 9 — Discharge

The doctor writes the discharge summary in the **Hospitalisations** tab, then reception clicks **Discharge** on the admissions page and the bed moves to *Cleaning*. Youssef receives a notification, and the summary appears in his app under **My record**, **Hospitalisations**. The timeline is complete.

## If something goes wrong

| Symptom | Fix |
|---|---|
| Login screen shows "API: http://…" with no demo buttons | The API is not reachable; check `pnpm api:dev` and, on mobile, `EXPO_PUBLIC_API_URL` |
| "No reader detected" | Expected without hardware; use the simulation panel |
| A dose is not due yet | The doses list shows upcoming ones; record vitals instead, or prescribe with a time a few minutes from now |
