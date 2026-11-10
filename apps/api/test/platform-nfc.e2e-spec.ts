/**
 * Architectural update: Pharmacist role removed, platform-level hospital management,
 * and patient NFC card management (activation by tap, loss, replacement requests),
 * with professional identification through the same central service.
 */
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PERMISSIONS, ROLE_PERMISSIONS, ROLES } from '@s7etna/shared-types';
import { api, bootApp, demoLogin } from './helpers';

let app: INestApplication;
const prisma = new PrismaClient();
const T: Record<string, string> = {};

beforeAll(async () => {
  app = await bootApp();
  for (const u of ['platform', 'admin', 'admin-casa', 'doctor', 'nurse', 'reception', 'doctor-rabat', 'patient', 'patient-ahmed']) T[u] = (await demoLogin(app, u)).accessToken;
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('Pharmacist role removed', () => {
  it('no longer exists in the role matrix, the database or the demo accounts', async () => {
    expect(ROLES as readonly string[]).not.toContain('PHARMACIST');
    expect(Object.keys(ROLE_PERMISSIONS)).not.toContain('PHARMACIST');
    expect(Object.values(PERMISSIONS)).not.toContain('pharmacy.dispense');
    expect(Object.values(PERMISSIONS)).not.toContain('inventory.manage');
    const roles = await prisma.$queryRaw<{ r: string }[]>`SELECT unnest(enum_range(NULL::"Role"))::text AS r`;
    expect(roles.map((x) => x.r)).not.toContain('PHARMACIST');
    expect(await prisma.permissionDef.count({ where: { code: { in: ['pharmacy.dispense', 'inventory.manage'] } } })).toBe(0);
    const demo = await api(app).get('/auth/demo-accounts').expect(200);
    expect(demo.body.accounts.map((a: { role: string }) => a.role)).not.toContain('PHARMACIST');
    expect(demo.body.accounts.map((a: { username: string }) => a.username)).not.toContain('pharmacist');
  });

  it('has no reachable endpoint and cannot be assigned to staff', async () => {
    await api(app, T.admin).get('/pharmacy/queue').expect(404);
    await api(app, T.admin).post('/pharmacy/dispense', {}).expect(404);
    await api(app, T.admin).post('/staff', { email: 'ph.test@chu-oujda.demo', displayName: 'Test', role: 'PHARMACIST', temporaryPassword: 'Temp-Pass-2026' }).expect(400);
  });

  it('keeps prescribing and nurse administration working', async () => {
    const work = await api(app, T.nurse).get('/medication-administrations/worklist').expect(200);
    expect(Array.isArray(work.body)).toBe(true);
    const doseRow = work.body.find((r: { doses: unknown[] }) => r.doses.length);
    expect(doseRow).toBeTruthy();
    const ws = await api(app, T.doctor).get('/workspace/doctor').expect(200);
    const pid = ws.body.inpatients[0].patient.id;
    const rx = await api(app, T.doctor).get(`/patients/${pid}/prescriptions`).expect(200);
    expect(rx.body.length).toBeGreaterThan(0);
    expect(rx.body[0].items[0]).not.toHaveProperty('dispensedQuantity');
  });
});

describe('Organization management by the platform team', () => {
  const name = `Groupe hospitalier test ${Date.now()}`;

  it('creates, validates, edits and audits organizations; refuses everyone else', async () => {
    for (const u of ['admin', 'doctor', 'reception', 'patient']) await api(app, T[u]).post('/organizations', { name, type: 'PRIVATE_CLINIC', city: 'Fès' }).expect(403);
    await api(app).post('/organizations', { name, type: 'PRIVATE_CLINIC', city: 'Fès' }).expect(401);
    await api(app, T.platform).post('/organizations', { name: 'X', type: 'PHARMACY', city: '' }).expect(400);
    const created = await api(app, T.platform).post('/organizations', { name: `  ${name}  `, type: 'PRIVATE_CLINIC', city: 'Fès' }).expect(201);
    expect(created.body).toMatchObject({ name, type: 'PRIVATE_CLINIC', city: 'Fès', status: 'ACTIVE', hospitals: [] });
    await api(app, T.platform).post('/organizations', { name: name.toUpperCase(), type: 'PRIVATE_CLINIC', city: 'Fès' }).expect(409);
    expect(await prisma.auditLog.count({ where: { action: 'ORGANIZATION_CREATED', resourceId: created.body.id } })).toBe(1);

    const upd = await api(app, T.platform).patch(`/organizations/${created.body.id}`, { expectedUpdatedAt: created.body.updatedAt, city: 'Meknès', type: 'PUBLIC_HOSPITAL_GROUP' }).expect(200);
    expect(upd.body).toMatchObject({ city: 'Meknès', type: 'PUBLIC_HOSPITAL_GROUP' });
    await api(app, T.platform).patch(`/organizations/${created.body.id}`, { expectedUpdatedAt: created.body.updatedAt, city: 'Ifrane' }).expect(409);
    await api(app, T.platform).patch(`/organizations/${created.body.id}`, { expectedUpdatedAt: upd.body.updatedAt }).expect(400);
    await api(app, T.admin).patch(`/organizations/${created.body.id}`, { expectedUpdatedAt: upd.body.updatedAt, name: 'Hijack' }).expect(403);
    const other = (await api(app, T.platform).get('/organizations').expect(200)).body.find((o: { id: string }) => o.id !== created.body.id);
    await api(app, T.platform).patch(`/organizations/${created.body.id}`, { expectedUpdatedAt: upd.body.updatedAt, name: other.name }).expect(409);
    expect(await prisma.auditLog.count({ where: { action: 'ORGANIZATION_UPDATED', resourceId: created.body.id } })).toBe(1);

    // The new organization can receive a hospital straight away.
    const h = await api(app, T.platform).post('/platform/hospitals', { organizationId: created.body.id, name: 'Clinique test Meknès', code: `ORG-${Date.now().toString(36).toUpperCase()}`.slice(0, 20), type: 'CLINIQUE_PRIVEE', address: '10 avenue des FAR', city: 'Meknès', phone: '0535000000' }).expect(201);
    expect(h.body.organizationId).toBe(created.body.id);
  });
});

describe('Hospital management by the platform team', () => {
  const code = `TST-${Date.now().toString(36).toUpperCase()}`.slice(0, 20);
  let created: { id: string; updatedAt: string; organizationId: string };

  it('is refused to hospital administrators, clinicians and anonymous callers', async () => {
    const org = (await api(app, T.platform).get('/organizations').expect(200)).body[0];
    const body = { organizationId: org.id, name: 'Hôpital test', code: 'NOPE-1', type: 'CHP', address: '1 avenue Test', city: 'Oujda', phone: '+212536000000' };
    for (const u of ['admin', 'admin-casa', 'doctor', 'reception', 'patient']) {
      await api(app, T[u]).get('/platform/hospitals').expect(403);
      await api(app, T[u]).post('/platform/hospitals', body).expect(403);
    }
    await api(app).get('/platform/hospitals').expect(401);
    expect(await prisma.hospital.count({ where: { code: 'NOPE-1' } })).toBe(0);
  });

  it('creates a hospital with an initial administrator, validates input and audits it', async () => {
    const org = (await api(app, T.platform).get('/organizations').expect(200)).body.find((o: { name: string }) => o.name.includes('Oujda'));
    const patientsBefore = await prisma.patient.count();
    await api(app, T.platform).post('/platform/hospitals', { organizationId: org.id, name: 'X', code: 'bad code!', type: 'NOPE', address: '1', city: '', phone: '123' }).expect(400);
    const res = await api(app, T.platform).post('/platform/hospitals', {
      organizationId: org.id, name: 'Centre hospitalier provincial de Berkane', code, type: 'CHP', address: 'Boulevard Mohammed V', city: 'Berkane', region: "L'Oriental",
      phone: '0536 61 23 45', email: 'Contact@CHP-Berkane.demo', initialAdmin: { name: 'Admin Berkane', email: `admin.${code.toLowerCase()}@chp.demo`, temporaryPassword: 'Berkane-Temp-2026' },
    }).expect(201);
    created = res.body;
    expect(res.body).toMatchObject({ code, type: 'CHP', status: 'ACTIVE', phone: '0536612345', email: 'contact@chp-berkane.demo' });
    await api(app, T.platform).post('/platform/hospitals', { organizationId: org.id, name: 'Doublon', code, type: 'CHP', address: 'Rue du doublon', city: 'Berkane', phone: '0536612345' }).expect(409);
    const admin = await prisma.user.findUnique({ where: { email: `admin.${code.toLowerCase()}@chp.demo` }, include: { roles: true, memberships: true } });
    expect(admin?.roles.map((r) => r.role)).toEqual(['HOSPITAL_ADMIN']);
    expect(admin?.memberships[0].hospitalId).toBe(created.id);
    const audit = await prisma.auditLog.findFirst({ where: { action: 'HOSPITAL_REGISTERED', resourceId: created.id } });
    expect(audit).toBeTruthy();
    expect(await prisma.patient.count()).toBe(patientsBefore);
    const list = await api(app, T.platform).get('/platform/hospitals', ).query({ q: code }).expect(200);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].counts).toEqual({ departments: 0, staff: 1, beds: 0 });
  });

  it('edits details with optimistic concurrency and records status changes', async () => {
    const upd = await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: created.updatedAt, address: 'Avenue Hassan II', status: 'LIMITED' }).expect(200);
    expect(upd.body).toMatchObject({ address: 'Avenue Hassan II', status: 'LIMITED' });
    // The old version is now stale.
    await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: created.updatedAt, name: 'Concurrent edit' }).expect(409);
    await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: upd.body.updatedAt }).expect(400);
    await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: upd.body.updatedAt, phone: 'abc' }).expect(400);
    await api(app, T['admin']).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: upd.body.updatedAt, name: 'Hijack' }).expect(403);
    const log = await prisma.auditLog.findFirst({ where: { action: 'HOSPITAL_STATUS_CHANGED', resourceId: created.id } });
    expect(log?.metadata).toMatchObject({ from: 'ACTIVE', to: 'LIMITED' });
    created = upd.body;
  });

  it('moves an empty hospital between organizations but refuses one with activity', async () => {
    const orgs = (await api(app, T.platform).get('/organizations').expect(200)).body as { id: string; hospitals: { code: string }[] }[];
    const other = orgs.find((o) => o.id !== created.organizationId)!;
    const moved = await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: created.updatedAt, organizationId: other.id }).expect(200);
    expect(moved.body.organizationId).toBe(other.id);
    const chu = (await api(app, T.platform).get('/platform/hospitals').query({ q: 'CHU-OUJ' }).expect(200)).body[0];
    const before = await prisma.encounter.count({ where: { hospitalId: chu.id } });
    const r = await api(app, T.platform).patch(`/platform/hospitals/${chu.id}`, { expectedUpdatedAt: chu.updatedAt, organizationId: other.id }).expect(409);
    expect(r.body.code).toBe('HOSPITAL_HAS_ACTIVITY');
    expect((await prisma.hospital.findUnique({ where: { id: chu.id } }))?.organizationId).toBe(chu.organizationId);
    expect(await prisma.encounter.count({ where: { hospitalId: chu.id } })).toBe(before);
    created = moved.body;
  });

  it('suspending a hospital stops its staff from working there', async () => {
    const login = await api(app).post('/auth/login', { email: `admin.${code.toLowerCase()}@chp.demo`, password: 'Berkane-Temp-2026' }).expect(200);
    await api(app, login.body.accessToken).get('/auth/me').expect(200);
    await api(app, T.platform).patch(`/platform/hospitals/${created.id}`, { expectedUpdatedAt: created.updatedAt, status: 'SUSPENDED' }).expect(200);
    const denied = await api(app, login.body.accessToken).get('/auth/me').expect(401);
    expect(denied.body.code).toBe('HOSPITAL_UNAVAILABLE');
  });
});

describe('Patient NFC card management and professional NFC identification', () => {
  let ahmedId: string;
  let pendingCredential: string;

  it('lets the patient see their cards, report loss and request a replacement', async () => {
    const mine = await api(app, T['patient-ahmed']).get('/me/nfc').expect(200);
    ahmedId = (await prisma.user.findFirstOrThrow({ where: { demoUsername: 'patient-ahmed' }, include: { patient: true } })).patient!.id;
    expect(JSON.stringify(mine.body)).not.toMatch(/tokenHash|s7n:1:/);
    const active = mine.body.cards.find((c: { status: string }) => c.status === 'ACTIVE');
    if (active) {
      await api(app, T['patient-ahmed']).post(`/nfc/cards/${active.id}/report-lost`).expect(200);
    }
    // A patient cannot report another patient's card.
    const fatima = await api(app, T.patient).get('/me/nfc').expect(200);
    const fatimaActive = fatima.body.cards.find((c: { status: string }) => c.status === 'ACTIVE');
    if (fatimaActive) await api(app, T['patient-ahmed']).post(`/nfc/cards/${fatimaActive.id}/report-lost`).expect(404);
    await api(app, T['patient-ahmed']).post('/me/nfc/requests', { reason: 'STOLEN' }).expect(400);
    const req = await api(app, T['patient-ahmed']).post('/me/nfc/requests', { reason: 'LOST', note: 'Perdue au marché' }).expect(201);
    expect(req.body.status).toBe('OPEN');
    await api(app, T['patient-ahmed']).post('/me/nfc/requests', { reason: 'LOST' }).expect(400);
    const staffView = await api(app, T.reception).get(`/nfc/patients/${ahmedId}/requests`).expect(200);
    expect(staffView.body[0]).toMatchObject({ status: 'OPEN', reason: 'LOST' });
    await api(app, T.doctor).get('/me/nfc').expect(403);
  });

  it('issues a card pending patient activation, which cannot identify anyone until activated', async () => {
    const issued = await api(app, T.reception).post('/nfc/cards', { patientId: ahmedId, simulated: true, requireActivation: true }).expect(201);
    expect(issued.body.card.status).toBe('PENDING');
    pendingCredential = issued.body.ndefPayload;
    const req = (await api(app, T.reception).get(`/nfc/patients/${ahmedId}/requests`).expect(200)).body[0];
    expect(req).toMatchObject({ status: 'FULFILLED', fulfilledCardId: issued.body.card.id });
    await api(app, T.doctor).post('/patient-identity/resolve', { credential: pendingCredential }).expect(404);
    const notif = await prisma.notification.findFirst({ where: { patientId: ahmedId, title: 'Nouvelle carte à activer' } });
    expect(notif).toBeTruthy();
  });

  it('only the card holder can activate it, by presenting the token read from the card', async () => {
    await api(app, T.patient).post('/me/nfc/activate', { credential: pendingCredential }).expect(404);
    await api(app, T['patient-ahmed']).post('/me/nfc/activate', { credential: 's7q:1:' + 'A'.repeat(43) }).expect(404);
    await api(app, T.reception).post('/me/nfc/activate', { credential: pendingCredential }).expect(403);
    const ok = await api(app, T['patient-ahmed']).post('/me/nfc/activate', { credential: pendingCredential }).expect(200);
    expect(ok.body.status).toBe('ACTIVE');
    await api(app, T['patient-ahmed']).post('/me/nfc/activate', { credential: pendingCredential }).expect(404);
    expect(await prisma.nfcCard.count({ where: { patientId: ahmedId, status: 'ACTIVE' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'NFC_CARD_ACTIVATED', patientId: ahmedId } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'NFC_CARD_ACTIVATION_FAILED', patientId: { not: null } } })).toBeGreaterThanOrEqual(2);
  });

  it('identifies the patient for doctors and nurses, while access still follows role and care relationship', async () => {
    const doctor = await api(app, T.doctor).post('/patient-identity/resolve', { credential: pendingCredential }).expect(200);
    expect(doctor.body).toMatchObject({ method: 'NFC', patient: { id: ahmedId }, access: { allowed: true, level: 'CLINICAL' } });
    const nurse = await api(app, T.nurse).post('/patient-identity/resolve', { credential: pendingCredential }).expect(200);
    expect(nurse.body.access.allowed).toBe(true);
    const reception = await api(app, T.reception).post('/patient-identity/resolve', { credential: pendingCredential }).expect(200);
    expect(reception.body.access.level).toBe('ADMINISTRATIVE');
    // Possession of the card does not grant access across organisations.
    const outsider = await api(app, T['doctor-rabat']).post('/patient-identity/resolve', { credential: pendingCredential }).expect(200);
    expect(outsider.body.access.allowed).toBe(false);
    await api(app, T['doctor-rabat']).get(`/patients/${ahmedId}/summary`).expect(403);
    const mine = await api(app, T['patient-ahmed']).get('/me/nfc').expect(200);
    expect(mine.body.cards.find((c: { status: string }) => c.status === 'ACTIVE').lastUsedAt).not.toBeNull();
  });
});
