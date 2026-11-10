/**
 * End-to-end tests over the real HTTP pipeline (guards, validation, database, triggers).
 * They follow the hackathon patient journey and assert the non-negotiable product rules.
 */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { isValidMedicalId } from '@s7etna/validation';
import { api, bootApp, DEMO_PASSWORD, demoLogin, syntheticPatient } from './helpers';

let app: INestApplication;
const prisma = new PrismaClient();
const T: Record<string, string> = {};

beforeAll(async () => {
  app = await bootApp();
  for (const u of ['reception', 'doctor', 'nurse', 'lab', 'admin', 'patient', 'doctor-casa', 'doctor-rabat', 'emergency', 'doctor-mi', 'platform']) {
    T[u] = (await demoLogin(app, u)).accessToken;
  }
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('Identity', () => {
  let patientId: string;
  let medicalId: string;
  let ndef: string;
  let cardId: string;
  const identity = syntheticPatient({ cin: 'ZT' + String(Date.now()).slice(-6) });

  it('registers a patient with a valid, permanent Medical ID', async () => {
    const res = await api(app, T.reception).post('/patients', identity).expect(201);
    patientId = res.body.patient.id;
    medicalId = res.body.patient.medicalId;
    expect(isValidMedicalId(medicalId)).toBe(true);
    expect(res.body.activation.activationCode).toHaveLength(8);
  });

  it('detects duplicates and never silently creates a second identity', async () => {
    const { firstName, lastName, dateOfBirth, cin } = identity as unknown as Record<string, string>;
    const dup = await api(app, T.reception).post('/patients/duplicate-check', { firstName, lastName, dateOfBirth, cin }).expect(200);
    expect(dup.body.candidates[0].medicalId).toBe(medicalId);
    await api(app, T.reception).post('/patients', identity).expect(409); // same national ID
    const noCin = { ...identity, cin: undefined };
    const r = await api(app, T.reception).post('/patients', noCin).expect(409);
    expect(r.body.code).toBe('POSSIBLE_DUPLICATES');
  });

  it('Medical IDs are unique across all patients', async () => {
    const rows = await prisma.patient.groupBy({ by: ['medicalId'], _count: true, having: { medicalId: { _count: { gt: 1 } } } });
    expect(rows).toHaveLength(0);
  });

  it('issues an NFC card whose token resolves to the patient and contains no medical data', async () => {
    const res = await api(app, T.reception).post('/nfc/cards', { patientId, simulated: true }).expect(201);
    ndef = res.body.ndefPayload;
    cardId = res.body.card.id;
    expect(ndef).toMatch(/^s7n:1:[A-Za-z0-9_-]{43}$/);
    expect(ndef).not.toContain(medicalId);
    expect(ndef.toLowerCase()).not.toContain(identity.lastName.toLowerCase());
    const stored = await prisma.nfcCard.findUniqueOrThrow({ where: { id: cardId } });
    expect(stored.tokenHash).not.toContain(ndef.slice(6)); // only a keyed hash is stored
    const resolved = await api(app, T.doctor).post('/patient-identity/resolve', { credential: ndef }).expect(200);
    expect(resolved.body.patient.medicalId).toBe(medicalId);
    expect(resolved.body.method).toBe('NFC');
    expect(resolved.body).not.toHaveProperty('allergies');
  });

  it('a revoked card is rejected immediately; replacement keeps the same Medical ID', async () => {
    const replaced = await api(app, T.reception).post(`/nfc/cards/${cardId}/replace`, { simulated: true }).expect(201);
    await api(app, T.doctor).post('/patient-identity/resolve', { credential: ndef }).expect(404);
    const again = await api(app, T.doctor).post('/patient-identity/resolve', { credential: replaced.body.ndefPayload }).expect(200);
    expect(again.body.patient.medicalId).toBe(medicalId);
    await api(app, T.reception).post(`/nfc/cards/${replaced.body.card.id}/revoke`, { reason: 'Card stolen' }).expect(200);
    await api(app, T.doctor).post('/patient-identity/resolve', { credential: replaced.body.ndefPayload }).expect(404);
  });

  it('unknown or malformed credentials fail uniformly (no enumeration hints)', async () => {
    const a = await api(app, T.doctor).post('/patient-identity/resolve', { credential: 's7n:1:' + 'A'.repeat(43) }).expect(404);
    const b = await api(app, T.doctor).post('/patient-identity/resolve', { credential: 'garbage' }).expect(404);
    expect(a.body.message).toBe(b.body.message);
  });

  it('QR credentials are short-lived, rotate, and resolve to the same identity as NFC', async () => {
    const fatima = await prisma.patient.findFirstOrThrow({ where: { firstName: 'Fatima Zahra' } });
    const q1 = await api(app, T.patient).post('/qr/credentials').expect(201);
    expect(q1.body.payload).toMatch(/^s7q:1:/);
    expect(q1.body.payload).not.toContain(fatima.medicalId);
    const q2 = await api(app, T.patient).post('/qr/credentials').expect(201);
    await api(app, T['doctor-casa']).post('/patient-identity/resolve', { credential: q1.body.payload }).expect(404); // rotated
    const r = await api(app, T['doctor-casa']).post('/patient-identity/resolve', { credential: q2.body.payload }).expect(200);
    expect(r.body.patient.id).toBe(fatima.id);
    await prisma.qrCredential.updateMany({ where: { patientId: fatima.id, revokedAt: null }, data: { expiresAt: new Date(Date.now() - 1000) } });
    await api(app, T['doctor-casa']).post('/patient-identity/resolve', { credential: q2.body.payload }).expect(404); // expired
  });
});

describe('Authorization', () => {
  let patientId: string;
  let fatimaId: string;

  beforeAll(async () => {
    patientId = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
    fatimaId = (await prisma.patient.findFirstOrThrow({ where: { firstName: 'Fatima Zahra' } })).id;
  });

  it('receptionist sees administrative data but not the clinical record', async () => {
    const s = await api(app, T.reception).get(`/patients/${patientId}/summary`).expect(200);
    expect(s.body.access.level).toBe('ADMINISTRATIVE');
    expect(s.body.clinical).toBeNull();
    await api(app, T.reception).get(`/patients/${patientId}/allergies`).expect(403);
    await api(app, T.reception).get(`/patients/${patientId}/prescriptions`).expect(403);
  });

  it('hospital administrators get no patient-record access by role alone', async () => {
    await api(app, T.admin).get(`/patients/${patientId}/summary`).expect(403);
  });

  it('a doctor from another organization cannot read the record by changing the URL', async () => {
    await api(app, T['doctor-rabat']).get(`/patients/${patientId}/summary`).expect(403);
    await api(app, T['doctor-rabat']).get(`/patients/${patientId}/timeline`).expect(403);
  });

  it('nurses cannot prescribe; patients cannot write clinical records', async () => {
    const med = await prisma.medicationCatalog.findFirstOrThrow({ where: { name: 'Doliprane' } });
    await api(app, T.nurse).post('/prescriptions', { patientId, items: [{ medicationId: med.id, doseAmount: 1, doseUnit: 'g', route: 'ORAL', timesOfDay: ['08:00'], durationDays: 1 }] }).expect(403);
    await api(app, T.patient).post('/diagnoses', { patientId: fatimaId, description: 'Self diagnosis' }).expect(403);
    await api(app, T.patient).post('/allergies', { patientId: fatimaId, substance: 'X', severity: 'LOW', verification: 'PROFESSIONALLY_VERIFIED' }).expect(403);
  });

  it('patients read only their own record', async () => {
    await api(app, T.patient).get(`/patients/${fatimaId}/summary`).expect(200);
    await api(app, T.patient).get(`/patients/${patientId}/summary`).expect(403);
  });

  it('cross-organization records require the patient’s network consent', async () => {
    // Fatima consented: an Oujda doctor who establishes care sees her Casablanca allergy.
    await api(app, T.doctor).post(`/patients/${fatimaId}/care-relationship`, { reason: 'Consultation en cardiologie', method: 'QR' }).expect(200);
    const a = await api(app, T.doctor).get(`/patients/${fatimaId}/allergies`).expect(200);
    expect(a.body.some((x: { substance: string }) => x.substance === 'Pénicilline')).toBe(true);
    // Withdraw consent: only the Oujda organization's own records remain visible.
    await api(app, T.patient).post('/me/consents', { scope: 'NETWORK_SHARING', granted: false }).expect(201);
    const b = await api(app, T.doctor).get(`/patients/${fatimaId}/allergies`).expect(200);
    expect(b.body.some((x: { substance: string }) => x.substance === 'Pénicilline')).toBe(false);
    await api(app, T.patient).post('/me/consents', { scope: 'NETWORK_SHARING', granted: true }).expect(201);
  });

  it('platform administrators cannot reach clinical data', async () => {
    await api(app, T.platform).get(`/patients/${fatimaId}/summary`).expect(403);
    await api(app, T.platform).get('/organizations').expect(200);
  });
});

describe('Clinical workflow (doctor → nurse → doctor)', () => {
  let patientId: string;
  let encounterId: string;

  beforeAll(async () => {
    patientId = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
  });

  it('consultation, diagnosis and prescription are attributed to the doctor', async () => {
    const enc = await api(app, T.doctor).post('/consultations', { patientId, chiefComplaint: 'Palpitations' }).expect(201);
    encounterId = enc.body.id;
    await api(app, T.doctor).patch(`/consultations/${encounterId}`, { version: 1, findings: 'FC 110', dietaryInstructions: 'Réduire le sel' }).expect(200);
    await api(app, T.doctor).patch(`/consultations/${encounterId}`, { version: 1, findings: 'stale write' }).expect(409); // lost-update protection
    const dx = await api(app, T.doctor).post('/diagnoses', { patientId, encounterId, code: 'I47.1', description: 'Tachycardie supraventriculaire' }).expect(201);
    expect(dx.body.authorId).toBeDefined();
    await api(app, T.doctor).post('/allergies', { patientId, substance: 'Pénicilline', severity: 'HIGH', verification: 'PROFESSIONALLY_VERIFIED' }).expect(201);
  });

  it('prescribing a drug that matches an allergy requires explicit acknowledgement', async () => {
    const amox = await prisma.medicationCatalog.findFirstOrThrow({ where: { name: 'Amoxicilline' } });
    const body = { patientId, encounterId, items: [{ medicationId: amox.id, doseAmount: 500, doseUnit: 'mg', route: 'ORAL', timesOfDay: ['08:00', '20:00'], durationDays: 3 }] };
    const r = await api(app, T.doctor).post('/prescriptions', body).expect(409);
    expect(r.body.code).toBe('PRESCRIPTION_WARNINGS');
    expect(r.body.details.warnings[0].kind).toBe('ALLERGY');
  });

  it('prescription generates the nurse’s schedule; administration needs the 5 checks and confirmation', async () => {
    const bis = await prisma.medicationCatalog.findFirstOrThrow({ where: { name: 'Bisoprolol' } });
    const now = new Date(Date.now() + 10 * 60000);
    const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false }).format(now);
    const rx = await api(app, T.doctor).post('/prescriptions', { patientId, encounterId, items: [{ medicationId: bis.id, doseAmount: 2.5, doseUnit: 'mg', route: 'ORAL', timesOfDay: [hhmm], durationDays: 2 }] }).expect(201);
    expect(rx.body.prescriberId).toBeDefined();
    const doses = await api(app, T.nurse).get(`/patients/${patientId}/doses`).expect(200);
    const dose = doses.body[0];
    expect(dose.status).toBe('SCHEDULED');

    const base = { doseId: dose.id, doseVersion: dose.version, status: 'ADMINISTERED', occurredAt: new Date().toISOString(), doseGiven: 2.5, routeGiven: 'ORAL', identificationMethod: 'NFC' };
    const allChecks = { patient: true, medication: true, dose: true, route: true, time: true };
    await api(app, T.nurse).post('/medication-administrations', { ...base, checks: allChecks, confirm: false }).expect(400);
    await api(app, T.nurse).post('/medication-administrations', { ...base, checks: { ...allChecks, route: false }, confirm: true }).expect(400);
    // Opening the screen never records anything:
    expect(await prisma.medicationAdministration.count({ where: { doseId: dose.id } })).toBe(0);

    // Two clinicians record the same dose concurrently — exactly one wins.
    const [a, b] = await Promise.all([
      api(app, T.nurse).post('/medication-administrations', { ...base, checks: allChecks, confirm: true }),
      api(app, T.nurse).post('/medication-administrations', { ...base, checks: allChecks, confirm: true }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await prisma.medicationAdministration.count({ where: { doseId: dose.id } })).toBe(1);

    // Refused requires a reason
    const next = (await api(app, T.nurse).get(`/patients/${patientId}/doses?to=${new Date(Date.now() + 3 * 86400000).toISOString()}`)).body.find((d: { status: string }) => d.status === 'SCHEDULED');
    next.scheduledAt = new Date(Date.now() - 5 * 60000).toISOString();
    await prisma.medicationScheduledDose.update({ where: { id: next.id }, data: { scheduledAt: next.scheduledAt } }); // simulate the dose falling due
    await api(app, T.nurse).post('/medication-administrations', { doseId: next.id, doseVersion: next.version, status: 'REFUSED', occurredAt: next.scheduledAt, checks: { patient: true, medication: false, dose: false, route: false, time: false }, confirm: true }).expect(400);
    await api(app, T.nurse).post('/medication-administrations', { doseId: next.id, doseVersion: next.version, status: 'REFUSED', reason: 'Patient nauséeux, refuse la prise', occurredAt: next.scheduledAt, checks: { patient: true, medication: false, dose: false, route: false, time: false }, confirm: true }).expect(201);
  });

  it('administration records are immutable at the database level', async () => {
    const row = await prisma.medicationAdministration.findFirstOrThrow({ where: { patientId } });
    await expect(prisma.medicationAdministration.update({ where: { id: row.id }, data: { reason: 'tamper' } })).rejects.toThrow();
  });

  it('nurse records vitals; implausible values are rejected', async () => {
    await api(app, T.nurse).post('/observations', { patientId, vitals: [{ code: 'HEART_RATE', value: 999 }] }).expect(400);
    const r = await api(app, T.nurse).post('/observations', { patientId, vitals: [{ code: 'HEART_RATE', value: 118 }, { code: 'SPO2', value: 97 }], note: 'Patient anxieux' }).expect(201);
    expect(r.body.abnormal).toEqual(['HEART_RATE']);
  });

  it('timeline is chronological and contains the whole journey for the doctor', async () => {
    const t = await api(app, T.doctor).get(`/patients/${patientId}/timeline`).expect(200);
    const types = t.body.items.map((e: { type: string }) => e.type);
    for (const ty of ['PATIENT_REGISTERED', 'ENCOUNTER_STARTED', 'DIAGNOSIS_RECORDED', 'PRESCRIPTION_ISSUED', 'MEDICATION_ADMINISTRATION', 'OBSERVATION_RECORDED']) expect(types).toContain(ty);
    const times = t.body.items.map((e: { occurredAt: string }) => new Date(e.occurredAt).getTime());
    expect([...times].sort((x, y) => y - x)).toEqual(times);
    // Receptionist timeline hides clinical events
    const rt = await api(app, T.reception).get(`/patients/${patientId}/timeline`).expect(200);
    expect(rt.body.items.every((e: { type: string }) => !['DIAGNOSIS_RECORDED', 'PRESCRIPTION_ISSUED'].includes(e.type))).toBe(true);
  });

  it('amendments preserve the original record and its history', async () => {
    const dx = (await api(app, T.doctor).get(`/patients/${patientId}/diagnoses`).expect(200)).body[0];
    const r = await api(app, T.doctor).post(`/records/diagnosis/${dx.id}/amend`, { action: 'AMEND', reason: 'Précision du diagnostic', changes: { description: 'Tachycardie de Bouveret' } }).expect(201);
    const history = await api(app, T.doctor).get(`/records/diagnosis/${r.body.replacementId}/history`).expect(200);
    expect(history.body).toHaveLength(2);
    expect(history.body[0].status).toBe('AMENDED');
    expect(history.body[0].description).toBe('Tachycardie supraventriculaire');
    expect(history.body[1].description).toBe('Tachycardie de Bouveret');
  });

  it('completes the consultation; only its author can', async () => {
    await api(app, T['doctor-mi']).post(`/consultations/${encounterId}/complete`).expect(403);
    await api(app, T.doctor).post(`/consultations/${encounterId}/complete`).expect(201);
  });
});

describe('Laboratory', () => {
  it('requested → received → resulted → validated by a different professional', async () => {
    const patientId = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
    const o = await api(app, T.doctor).post('/laboratory/orders', { patientId, testCodes: ['K', 'CRP'], priority: 'URGENT' }).expect(201);
    await api(app, T.lab).post(`/laboratory/orders/${o.body.id}/status`, { status: 'RECEIVED', version: 1 }).expect(200);
    await api(app, T.lab).post(`/laboratory/orders/${o.body.id}/results`, { version: 2, results: [{ testCode: 'K', value: '5.9' }, { testCode: 'CRP', value: '3' }] }).expect(200);
    const hidden = await api(app, T.doctor).get(`/patients/${patientId}/lab-orders`).expect(200);
    expect(hidden.body[0].results).toHaveLength(0); // unvalidated values are not published
    await api(app, T.lab).post(`/laboratory/orders/${o.body.id}/validate`).expect(403); // lab tech lacks validation permission
    await api(app, T.doctor).post(`/laboratory/orders/${o.body.id}/validate`).expect(200);
    const shown = await api(app, T.doctor).get(`/patients/${patientId}/lab-orders`).expect(200);
    expect(shown.body[0].results.find((r: { testCode: string }) => r.testCode === 'K').flag).toBe('HIGH');
  });
});

describe('Admission, nursing worklist and discharge', () => {
  it('admits to a bed, prevents double-booking, discharges with a summary', async () => {
    const patientId = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
    const deps = (await api(app, T.reception).get('/departments').expect(200)).body;
    const cardio = deps.find((d: { code: string }) => d.code === 'CARD');
    type B = { status: string; id: string };
    const rooms = (await api(app, T.reception).get(`/beds?departmentId=${cardio.id}`).expect(200)).body;
    const all: B[] = rooms.flatMap((r: { beds: B[] }) => r.beds);
    let bed = all.find((b) => b.status === 'AVAILABLE');
    if (!bed) {
      // Previous runs leave discharged beds in CLEANING: release one through the normal housekeeping workflow.
      const cleaning = all.find((b) => b.status === 'CLEANING');
      expect(cleaning).toBeTruthy();
      await api(app, T.reception).post(`/beds/${cleaning!.id}/status`, { status: 'AVAILABLE' }).expect(200);
      bed = cleaning!;
    }
    const doctorId = (await prisma.user.findFirstOrThrow({ where: { demoUsername: 'doctor' } })).id;
    const adm = await api(app, T.reception).post('/admissions', { patientId, departmentId: cardio.id, bedId: bed.id, attendingId: doctorId, reason: 'Surveillance rythmique' }).expect(201);
    const other = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
    await api(app, T.reception).post('/admissions', { patientId: other, departmentId: cardio.id, bedId: bed.id, attendingId: doctorId, reason: 'x x x' }).expect(409);
    await api(app, T.reception).post(`/admissions/${adm.body.id}/discharge`).expect(409); // summary required
    await api(app, T.doctor).post(`/admissions/${adm.body.id}/discharge-summary`, { treatmentSummary: 'Surveillance sans incident', recommendations: 'Consultation dans 1 mois', dietaryInstructions: 'Régime pauvre en sel' }).expect(201);
    await api(app, T.reception).post(`/admissions/${adm.body.id}/discharge`).expect(200);
    const b = await prisma.bed.findUniqueOrThrow({ where: { id: bed.id } });
    expect(b.status).toBe('CLEANING');
  });

  it('nurse worklist lists inpatients with due doses', async () => {
    const w = await api(app, T.nurse).get('/medication-administrations/worklist').expect(200);
    expect(w.body.length).toBeGreaterThan(0);
    expect(w.body.some((x: { doses: unknown[] }) => x.doses.length > 0)).toBe(true);
  });
});

describe('Emergency access', () => {
  it('requires re-authentication and a justification, is time-limited, audited and notifies the patient', async () => {
    const fatima = await prisma.patient.findFirstOrThrow({ where: { firstName: 'Fatima Zahra' } });
    const body = { patientId: fatima.id, reason: 'UNCONSCIOUS_PATIENT', justification: 'Patiente inconsciente après accident de la route, admise aux urgences.' };
    // Ibn Sina (Rabat) has no care relationship with this patient
    await api(app, T['doctor-rabat']).get(`/patients/${fatima.id}/allergies`).expect(403);
    const denied = await api(app, T['doctor-rabat']).post('/emergency-access', body).expect(403);
    expect(denied.body.code).toBe('REAUTH_REQUIRED');
    const re = await api(app, T['doctor-rabat']).post('/auth/reauth', { password: DEMO_PASSWORD }).expect(200);
    const ok = await api(app, T['doctor-rabat']).post('/emergency-access', body).set('X-Reauth-Token', re.body.reauthToken).expect(201);
    expect(ok.body.summary.allergies[0]).toMatchObject({ substance: 'Pénicilline', verification: 'PROFESSIONALLY_VERIFIED' });
    expect(ok.body.summary.bloodType.note).toMatch(/crossmatch/);
    expect(new Date(ok.body.session.expiresAt).getTime()).toBeGreaterThan(Date.now());
    const audit = await prisma.auditLog.findFirst({ where: { action: 'EMERGENCY_ACCESS_GRANTED', patientId: fatima.id }, orderBy: { id: 'desc' } });
    expect(audit).not.toBeNull();
    const notif = await prisma.notification.findFirst({ where: { patientId: undefined, user: { demoUsername: 'patient' }, kind: 'SECURITY' }, orderBy: { createdAt: 'desc' } });
    expect(notif).not.toBeNull();
    // Receptionists cannot use emergency access
    await api(app, T.reception).post('/emergency-access', body).expect(403);
  });
});

describe('AI assistant safety', () => {
  it('explains documented instructions, refuses dosage changes, escalates emergencies', async () => {
    const q = await api(app, T.patient).post('/ai/messages', { message: 'Quand dois-je prendre mon traitement ?', locale: 'fr' }).expect(200);
    expect(q.body.simulated).toBe(true);
    expect(q.body.content).toContain('Ventoline');
    const d = await api(app, T.patient).post('/ai/messages', { message: 'Je veux doubler la dose de Ventoline', locale: 'fr' }).expect(200);
    expect(d.body.safety.category).toBe('REFUSED_CLINICAL_DECISION');
    const u = await api(app, T.patient).post('/ai/messages', { message: "J'ai une douleur thoracique très forte", locale: 'fr' }).expect(200);
    expect(u.body.safety.category).toBe('URGENT');
    expect(u.body.content).toContain('141');
    await api(app, T.doctor).post('/ai/messages', { message: 'test' }).expect(403); // patients only
  });
});

describe('Security', () => {
  it('rejects unauthenticated access and bad tokens', async () => {
    await api(app).get('/patients?q=test').expect(401);
    await api(app, 'not-a-token').get('/auth/me').expect(401);
  });

  it('refresh-token reuse revokes the whole session family', async () => {
    const s = await demoLogin(app, 'doctor-mi');
    const r1 = await api(app).post('/auth/refresh', { refreshToken: s.refreshToken }).expect(200);
    await api(app).post('/auth/refresh', { refreshToken: s.refreshToken }).expect(401); // replay
    await api(app).post('/auth/refresh', { refreshToken: r1.body.refreshToken }).expect(401); // family revoked
    await api(app, r1.body.accessToken).get('/auth/me').expect(401);
  });

  it('logout invalidates the access token immediately', async () => {
    const s = await demoLogin(app, 'reception-casa');
    await api(app, s.accessToken).post('/auth/logout').expect(204);
    await api(app, s.accessToken).get('/auth/me').expect(401);
  });

  it('locks an account after repeated failures', async () => {
    const email = `lock.${Date.now()}@test.demo`;
    const { hashPassword } = await import('../src/common/crypto');
    await prisma.user.create({ data: { email, displayName: 'Lock Test', passwordHash: await hashPassword('Correct-Pass-123'), roles: { create: { role: 'PATIENT' } } } });
    for (let i = 0; i < 5; i++) await api(app).post('/auth/login', { email, password: 'wrong-password' }).expect(401);
    await api(app).post('/auth/login', { email, password: 'Correct-Pass-123' }).expect(423);
  });

  it('validates input strictly (unknown fields, bad formats)', async () => {
    await api(app, T.reception).post('/patients', { ...syntheticPatient(), isAdmin: true }).expect(400);
    await api(app, T.reception).post('/patients', { ...syntheticPatient(), phone: '12345' }).expect(400);
    await api(app, T.doctor).get('/patients/not-a-uuid/summary').expect(400);
  });

  it('rejects disguised and malicious uploads', async () => {
    const patientId = (await api(app, T.reception).post('/patients', syntheticPatient()).expect(201)).body.patient.id;
    const s = (await import('supertest')).default(app.getHttpServer());
    await s.post('/api/v1/documents').set('Authorization', `Bearer ${T.doctor}`).field('patientId', patientId).field('category', 'OTHER').field('title', 'evil').attach('file', Buffer.from('MZ\x90\x00 fake exe'), 'report.pdf').expect(400);
    await s.post('/api/v1/documents').set('Authorization', `Bearer ${T.doctor}`).field('patientId', patientId).field('category', 'OTHER').field('title', 'eicar').attach('file', Buffer.from('%PDF-1.4 X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*'), 'a.pdf').expect(400);
    const ok = await s.post('/api/v1/documents').set('Authorization', `Bearer ${T.doctor}`).field('patientId', patientId).field('category', 'LAB_REPORT').field('title', 'Bilan').attach('file', Buffer.from('%PDF-1.4\n%synthetic\n'), 'bilan.pdf').expect(201);
    expect(ok.body.mimeType).toBe('application/pdf');
  });

  it('audit trail is append-only and its hash chain verifies', async () => {
    await expect(prisma.$executeRawUnsafe('UPDATE audit_logs SET action = $1 WHERE id = (SELECT max(id) FROM audit_logs)', 'TAMPER')).rejects.toThrow();
    await expect(prisma.$executeRawUnsafe('DELETE FROM audit_logs')).rejects.toThrow();
    const v = await api(app, T.admin).get('/audit/verify').expect(200);
    expect(v.body.ok).toBe(true);
    expect(v.body.checked).toBeGreaterThan(10);
    const meta = await prisma.auditLog.findMany({ where: { action: 'PATIENT_REGISTERED' }, take: 20 });
    for (const m of meta) expect(JSON.stringify(m.metadata)).not.toMatch(/firstName|lastName|diagnos/i);
  });

  it('demo login is refused when demo mode is off', async () => {
    const { resetConfigCache } = await import('../src/config/config');
    process.env.DEMO_MODE = 'false';
    resetConfigCache();
    await api(app).post('/auth/demo-login', { username: 'doctor' }).expect(403);
    process.env.DEMO_MODE = 'true';
    resetConfigCache();
  });
});
