/**
 * End-to-end coverage for the directory, analytics, professional workspaces, timeline filters,
 * notification preferences, assistant capabilities and realtime desktop↔mobile synchronisation.
 */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { io } from 'socket.io-client';
import { api, bootApp, demoLogin } from './helpers';

let app: INestApplication;
let baseUrl: string;
const prisma = new PrismaClient();
const T: Record<string, string> = {};

beforeAll(async () => {
  app = await bootApp();
  await app.listen(0);
  const addr = app.getHttpServer().address();
  baseUrl = `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 0}`;
  for (const u of ['reception', 'doctor', 'nurse', 'admin', 'platform', 'patient', 'patient-ahmed', 'doctor-rabat', 'lab']) T[u] = (await demoLogin(app, u)).accessToken;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('Seeded demonstration environment', () => {
  it('is large and interconnected enough to demonstrate every workflow', async () => {
    const [patients, doctors, nurses, receptionists, admins, appointments, consultations, prescriptions, labResults, administrations, nursingNotes, departments] = await Promise.all([
      prisma.patient.count(),
      prisma.hospitalStaff.count({ where: { role: 'DOCTOR' } }),
      prisma.hospitalStaff.count({ where: { role: 'NURSE' } }),
      prisma.hospitalStaff.count({ where: { role: 'RECEPTIONIST' } }),
      prisma.hospitalStaff.count({ where: { role: 'HOSPITAL_ADMIN' } }),
      prisma.appointment.count(), prisma.encounter.count({ where: { type: { not: 'INPATIENT' } } }), prisma.prescription.count(),
      prisma.laboratoryResult.count(), prisma.medicationAdministration.count(), prisma.clinicalNote.count({ where: { kind: 'NURSING' } }), prisma.department.count(),
    ]);
    expect(patients).toBeGreaterThanOrEqual(40);
    expect(doctors).toBeGreaterThanOrEqual(12);
    expect(nurses).toBeGreaterThanOrEqual(15);
    expect(receptionists).toBeGreaterThanOrEqual(5);
    expect(admins).toBeGreaterThanOrEqual(3);
    expect(departments).toBeGreaterThanOrEqual(8);
    expect(appointments).toBeGreaterThanOrEqual(100);
    expect(consultations).toBeGreaterThanOrEqual(80);
    expect(prescriptions).toBeGreaterThanOrEqual(50);
    expect(labResults).toBeGreaterThanOrEqual(60);
    expect(administrations).toBeGreaterThanOrEqual(100);
    expect(nursingNotes).toBeGreaterThanOrEqual(100);
    // Coherence: every administration belongs to a dose of a prescription of the same patient.
    const orphan = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*)::bigint AS n FROM medication_administrations a JOIN medication_scheduled_doses d ON d.id = a."doseId" WHERE d."patientId" <> a."patientId"`;
    expect(Number(orphan[0].n)).toBe(0);
  });

  it('seeded audit chain verifies', async () => {
    const v = await api(app, T.admin).get('/audit/verify').expect(200);
    expect(v.body.ok).toBe(true);
  });
});

describe('Patient directory', () => {
  it('paginates and filters patients known to the organisation', async () => {
    const all = await api(app, T.reception).get('/patients-directory?pageSize=10').expect(200);
    expect(all.body.items).toHaveLength(10);
    expect(all.body.total).toBeGreaterThan(10);
    expect(all.body.facets.cities.length).toBeGreaterThan(0);
    const admitted = await api(app, T.reception).get('/patients-directory?status=ADMITTED&pageSize=50').expect(200);
    expect(admitted.body.items.length).toBeGreaterThan(0);
    expect(admitted.body.items.every((p: { admission: unknown }) => p.admission)).toBe(true);
    const kids = await api(app, T.reception).get('/patients-directory?ageMax=12&pageSize=50').expect(200);
    expect(kids.body.items.every((p: { dateOfBirth: string }) => new Date(p.dateOfBirth).getFullYear() >= new Date().getFullYear() - 13)).toBe(true);
    const page2 = await api(app, T.reception).get('/patients-directory?pageSize=10&page=2').expect(200);
    expect(page2.body.items[0].id).not.toBe(all.body.items[0].id);
  });

  it('shows clinical alert counts only to clinical roles and never leaks other organisations', async () => {
    const rec = await api(app, T.reception).get('/patients-directory?pageSize=5').expect(200);
    expect(rec.body.items[0].highAlerts).toBeNull();
    const doc = await api(app, T.doctor).get('/patients-directory?pageSize=5').expect(200);
    expect(typeof doc.body.items[0].highAlerts).toBe('number');
    const rabat = await api(app, T['doctor-rabat']).get('/patients-directory?pageSize=100').expect(200);
    const oujda = await api(app, T.doctor).get('/patients-directory?pageSize=100').expect(200);
    const rabatIds = new Set(rabat.body.items.map((p: { id: string }) => p.id));
    expect(oujda.body.items.filter((p: { id: string }) => rabatIds.has(p.id)).length).toBeLessThan(oujda.body.items.length);
    await api(app, T.admin).get('/patients-directory').expect(403); // administrators: aggregates only
    await api(app, T.patient).get('/patients-directory').expect(403);
  });
});

describe('Administrator analytics', () => {
  it('returns aggregates computed from the database', async () => {
    const r = await api(app, T.admin).get('/analytics/overview').expect(200);
    const hosp = await prisma.hospital.findFirstOrThrow({ where: { code: 'CHU-OUJ' } });
    expect(r.body.totals.admitted).toBe(await prisma.hospitalAdmission.count({ where: { hospitalId: hosp.id, status: 'ADMITTED' } }));
    expect(r.body.consultationsPerDay).toHaveLength(30);
    expect(r.body.admissionsPerWeek.length).toBe(12);
    expect(r.body.departments.length).toBeGreaterThanOrEqual(8);
    expect(r.body.recentActivity.length).toBeGreaterThan(0);
    expect(JSON.stringify(r.body)).not.toMatch(/diagnos|allerg/i);
    const report = await api(app, T.admin).get('/analytics/report?days=90').expect(200);
    expect(report.body.rows.some((x: { consultations: number }) => x.consultations > 0)).toBe(true);
    const platform = await api(app, T.platform).get('/analytics/overview').expect(200);
    expect(platform.body.organizations).toHaveLength(3);
    await api(app, T.nurse).get('/analytics/overview').expect(403);
  });
});

describe('Professional workspaces', () => {
  it('doctor workspace lists assigned inpatients, today\'s schedule and results to validate', async () => {
    const r = await api(app, T.doctor).get('/workspace/doctor').expect(200);
    expect(r.body.inpatients.length).toBeGreaterThanOrEqual(3);
    expect(r.body.schedule.length).toBeGreaterThan(0);
    expect(r.body.recentConsultations.length).toBeGreaterThan(0);
    await api(app, T.nurse).get('/workspace/doctor').expect(403);
  });

  it('nursing workspace derives care tasks from live data and updates after an administration', async () => {
    let before = await api(app, T.nurse).get('/workspace/nursing').expect(200);
    expect(before.body.patients.length).toBeGreaterThan(0);
    if (!before.body.tasks.some((t: { type: string }) => t.type === 'DOSE')) {
      // Late at night every seeded dose in the window may already be recorded: the attending
      // doctor prescribes a dose due in 10 minutes for one of the department's inpatients.
      const ws = await api(app, T.doctor).get('/workspace/doctor').expect(200);
      const inpatient = ws.body.inpatients.find((p: { patient: { id: string } }) => before.body.patients.some((n: { patient: { id: string } }) => n.patient.id === p.patient.id));
      expect(inpatient).toBeTruthy();
      const med = await prisma.medicationCatalog.findFirstOrThrow({ where: { name: 'Bisoprolol' } });
      const hhmm = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Casablanca', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(Date.now() + 10 * 60000));
      const body = { patientId: inpatient.patient.id, items: [{ medicationId: med.id, doseAmount: 1.25, doseUnit: 'mg', route: 'ORAL', timesOfDay: [hhmm], durationDays: 1 }] };
      const first = await api(app, T.doctor).post('/prescriptions', body);
      if (first.status === 409) {
        const codes = first.body.details.warnings.map((w: { code: string }) => w.code);
        await api(app, T.doctor).post('/prescriptions', { ...body, acknowledgedWarnings: codes }).expect(201);
      } else expect(first.status).toBe(201);
      before = await api(app, T.nurse).get('/workspace/nursing').expect(200);
    }
    const doseTask = before.body.tasks.find((t: { type: string }) => t.type === 'DOSE');
    expect(doseTask).toBeDefined();
    const doseId = doseTask.id.slice(5);
    const dose = await prisma.medicationScheduledDose.findUniqueOrThrow({ where: { id: doseId } });
    await api(app, T.nurse).post('/medication-administrations', {
      doseId, doseVersion: dose.version, status: 'DELAYED', reason: 'Patient au service d\'imagerie', occurredAt: new Date().toISOString(),
      checks: { patient: true, medication: true, dose: true, route: true, time: true }, confirm: true,
    }).expect(201);
    const after = await api(app, T.nurse).get('/workspace/nursing').expect(200);
    expect(after.body.tasks.some((t: { id: string }) => t.id === doseTask.id)).toBe(false);
    await api(app, T.reception).get('/workspace/nursing').expect(403);
  });
});

describe('Timeline, notifications, assistant', () => {
  it('filters the timeline by category', async () => {
    const ahmed = await prisma.patient.findFirstOrThrow({ where: { firstName: 'Ahmed', lastName: 'BENJELLOUN' } });
    const med = await api(app, T.doctor).get(`/patients/${ahmed.id}/timeline?category=medication`).expect(200);
    expect(med.body.items.length).toBeGreaterThan(0);
    expect(med.body.items.every((e: { type: string }) => ['PRESCRIPTION_ISSUED', 'MEDICATION_ADMINISTRATION', 'MEDICATION_DISPENSED'].includes(e.type))).toBe(true);
    const all = await api(app, T.doctor).get(`/patients/${ahmed.id}/timeline`).expect(200);
    expect(all.body.items.length).toBeGreaterThan(med.body.items.length);
  });

  it('stores notification preferences but never allows disabling security notifications', async () => {
    const r = await api(app, T.patient).put('/notifications/preferences', { items: [{ kind: 'SECURITY', inApp: false, push: false }, { kind: 'APPOINTMENT_REMINDER', inApp: false, push: true }] }).expect(200);
    expect(r.body.find((p: { kind: string }) => p.kind === 'SECURITY').inApp).toBe(true);
    expect(r.body.find((p: { kind: string }) => p.kind === 'APPOINTMENT_REMINDER').inApp).toBe(false);
  });

  it('assistant explains terms and the patient\'s own validated results only', async () => {
    const term = await api(app, T['patient-ahmed']).post('/ai/messages', { message: "Que veut dire NT-proBNP ?", locale: 'fr' }).expect(200);
    expect(term.body.content).toMatch(/NT-proBNP/);
    const labs = await api(app, T['patient-ahmed']).post('/ai/messages', { message: 'Explique-moi mes résultats d\'analyse', locale: 'fr' }).expect(200);
    expect(labs.body.content).toMatch(/résultats validés/);
    expect(labs.body.content).toMatch(/n'est pas un diagnostic/);
    // Fatima's conversation id cannot be read by Ahmed
    const f = await api(app, T.patient).post('/ai/messages', { message: 'Bonjour', locale: 'fr' }).expect(200);
    await api(app, T['patient-ahmed']).get(`/ai/conversations/${f.body.conversationId}`).expect(404);
  });
});

describe('Desktop ↔ mobile synchronisation', () => {
  it('a nurse write on one device signals the patient room on another; unauthorised sockets cannot join', async () => {
    const ahmed = await prisma.patient.findFirstOrThrow({ where: { firstName: 'Ahmed', lastName: 'BENJELLOUN' } });
    const desktop = io(`${baseUrl}/realtime`, { auth: { token: T.doctor }, transports: ['websocket'] });
    const intruder = io(`${baseUrl}/realtime`, { auth: { token: T['doctor-rabat'] }, transports: ['websocket'] });
    await Promise.all([new Promise<void>((r) => desktop.on('connect', () => r())), new Promise<void>((r) => intruder.on('connect', () => r()))]);
    const ok = await desktop.emitWithAck('patient:subscribe', { patientId: ahmed.id });
    const denied = await intruder.emitWithAck('patient:subscribe', { patientId: ahmed.id });
    expect(ok.ok).toBe(true);
    expect(denied.ok).toBe(false);
    const received = new Promise<{ type: string }>((resolve) => desktop.on('patient:changed', resolve));
    let intruderGot = false;
    intruder.on('patient:changed', () => (intruderGot = true));
    await api(app, T.nurse).post('/observations', { patientId: ahmed.id, vitals: [{ code: 'HEART_RATE', value: 86 }] }).expect(201);
    const evt = await received;
    expect(evt.type).toBe('OBSERVATION_RECORDED');
    await new Promise((r) => setTimeout(r, 200));
    expect(intruderGot).toBe(false);
    desktop.close();
    intruder.close();
  });

  it('rejects a socket without a valid token', async () => {
    const s = io(`${baseUrl}/realtime`, { auth: { token: 'forged' }, transports: ['websocket'] });
    await new Promise<void>((r) => s.on('disconnect', () => r()));
    expect(s.connected).toBe(false);
  });
});

describe('Public website contact form', () => {
  it('accepts a valid request without authentication and lets only the platform admin read it', async () => {
    const res = await api(app).post('/public/contact', { name: 'Équipe test', email: 'pilote@example.org', organization: 'Clinique fictive', role: 'ETABLISSEMENT', message: 'Nous souhaitons une démonstration de la plateforme.', website: '' });
    expect(res.status).toBe(201);
    expect(res.body.reference).toMatch(/^[A-F0-9]{8}$/);
    expect(JSON.stringify(res.body)).not.toContain('pilote@example.org');

    const list = await api(app, T.platform).get('/organizations/contact-requests');
    expect(list.status).toBe(200);
    const mine = list.body.find((c: { email: string }) => c.email === 'pilote@example.org');
    expect(mine).toBeTruthy();
    for (const u of ['admin', 'doctor', 'patient']) expect((await api(app, T[u]).get('/organizations/contact-requests')).status).toBe(403);
    expect((await api(app).get('/organizations/contact-requests')).status).toBe(401);

    expect((await api(app, T.platform).post(`/organizations/contact-requests/${mine.id}/handled`)).status).toBe(200);
    expect((await prisma.contactRequest.findUnique({ where: { id: mine.id } }))?.handledAt).not.toBeNull();
    await prisma.contactRequest.deleteMany({ where: { email: 'pilote@example.org' } });
  });

  it('rejects invalid input and silently drops honeypot submissions', async () => {
    expect((await api(app).post('/public/contact', { name: 'X', email: 'not-an-email', role: 'ETABLISSEMENT', message: 'court' })).status).toBe(400);
    expect((await api(app).post('/public/contact', { name: 'Bot', email: 'bot@example.org', role: 'HACKER', message: 'Message suffisamment long.' })).status).toBe(400);
    const before = await prisma.contactRequest.count({ where: { email: 'spam@example.org' } });
    const spam = await api(app).post('/public/contact', { name: 'Spam', email: 'spam@example.org', role: 'AUTRE', message: 'Message suffisamment long.', website: 'http://spam.example' });
    expect(spam.status).toBe(201);
    expect(await prisma.contactRequest.count({ where: { email: 'spam@example.org' } })).toBe(before);
  });
});
