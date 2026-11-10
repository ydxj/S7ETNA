/**
 * S7ETNA synthetic demonstration environment. EVERY person, record and identifier is fictional.
 *
 *   pnpm --filter @s7etna/api seed       → populate an empty database (no-op if already seeded)
 *   pnpm db:reset                        → guarded drop + migrate + seed (development/demo only)
 *
 * Data is generated deterministically (seeded PRNG) around clinical scenarios so that each
 * patient's history, prescriptions, laboratory results, vitals and admissions are coherent.
 */
import 'reflect-metadata';
import { config as loadEnv } from '../src/config/env';
loadEnv();
import { MedRoute, Prisma, PrismaClient, Role } from '@prisma/client';
import { PERMISSIONS, ROLE_PERMISSIONS } from '@s7etna/shared-types';
import { addDaysYmd, moroccoLocalToUtc, moroccoYmd } from '@s7etna/shared-utilities';
import { normalizeName } from '@s7etna/validation';
import { randomUUID } from 'crypto';
import { mkdirSync, writeFileSync } from 'fs';
import { join, resolve } from 'path';
import { canonical, GENESIS } from '../src/audit/audit.service';
import { generateCardSerial, generateMedicalId, hashPassword, hmac, randomToken, sha256 } from '../src/common/crypto';
import { AR_LAST, DEMO_PASSWORD, FEMALE, HOSPITALS, LAB_TESTS, LAST, MALE, MEDICATIONS, SCENARIOS, STAFF, type RxSpec, type Scenario } from './demo/data';

export { DEMO_PASSWORD };
const prisma = new PrismaClient();
const PEPPER = process.env.IDENTITY_TOKEN_PEPPER!;
const PREFIX = process.env.MEDICAL_ID_PREFIX ?? 'S7';
const COUNTRY = process.env.MEDICAL_ID_COUNTRY ?? 'MA';
const DOC_DIR = resolve(process.env.DOCUMENT_STORAGE_DIR ?? './storage/documents');

/* ───────── deterministic randomness ───────── */
let seed = 20261108;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const int = (a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
const chance = (p: number) => rnd() < p;
const num = ([a, b]: [number, number], dec = 0) => Number((a + rnd() * (b - a)).toFixed(dec));
const phone = () => `+2126${int(10, 99)}${String(int(0, 999999)).padStart(6, '0')}`;

const NOW = new Date();
const TODAY = moroccoYmd(NOW);
const at = (daysAgo: number, hhmm: string) => moroccoLocalToUtc(addDaysYmd(TODAY, -daysAgo), hhmm);
const hhmm = (h: number, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const minutes = (d: Date, m: number) => new Date(d.getTime() + m * 60000);

/* ───────── collectors (bulk-inserted in FK order) ───────── */
const T = {
  encounters: [] as Prisma.EncounterCreateManyInput[], diagnoses: [] as Prisma.DiagnosisCreateManyInput[], conditions: [] as Prisma.ConditionCreateManyInput[],
  allergies: [] as Prisma.AllergyCreateManyInput[], notes: [] as Prisma.ClinicalNoteCreateManyInput[], prescriptions: [] as Prisma.PrescriptionCreateManyInput[],
  items: [] as Prisma.PrescriptionItemCreateManyInput[], doses: [] as Prisma.MedicationScheduledDoseCreateManyInput[], admins: [] as Prisma.MedicationAdministrationCreateManyInput[],
  observations: [] as Prisma.ObservationCreateManyInput[], labOrders: [] as Prisma.LaboratoryOrderCreateManyInput[], labResults: [] as Prisma.LaboratoryResultCreateManyInput[],
  admissions: [] as Prisma.HospitalAdmissionCreateManyInput[], bedAssign: [] as Prisma.PatientBedAssignmentCreateManyInput[], discharges: [] as Prisma.DischargeSummaryCreateManyInput[],
  appointments: [] as Prisma.AppointmentCreateManyInput[], timeline: [] as Prisma.TimelineEventCreateManyInput[], documents: [] as Prisma.MedicalDocumentCreateManyInput[],
  notifications: [] as Prisma.NotificationCreateManyInput[], care: new Map<string, Prisma.CareRelationshipCreateManyInput>(),
};
interface AuditSeed { occurredAt: Date; actorId: string | null; actorRole: string | null; organizationId: string | null; hospitalId: string | null; action: string; resourceType?: string; resourceId?: string; patientId?: string | null; metadata?: Record<string, unknown> }
const audits: AuditSeed[] = [];

interface Hosp { id: string; orgId: string; key: string; name: string; city: string; nearby: string[]; depts: Map<string, { id: string; name: string; beds: { id: string; label: string }[] }> }
interface StaffRow { id: string; role: Role; hospital: Hosp; deptCode?: string; deptId?: string; name: string }
const hospitals = new Map<string, Hosp>();
const staff: StaffRow[] = [];
const medId = new Map<string, { id: string; name: string; strength: string }>();
const labName = new Map(LAB_TESTS.map((l) => [l.code, l]));
const occupiedBeds = new Set<string>();

function tl(e: { patientId: string; type: string; occurredAt: Date; hosp: Hosp; actorId?: string; resourceType: string; resourceId: string; summary: string; status?: string; details?: Prisma.InputJsonValue; sensitivity?: string }) {
  T.timeline.push({ patientId: e.patientId, type: e.type, occurredAt: e.occurredAt, recordedAt: e.occurredAt, organizationId: e.hosp.orgId, hospitalId: e.hosp.id, actorId: e.actorId, resourceType: e.resourceType, resourceId: e.resourceId, summary: e.summary, status: e.status ?? 'ACTIVE', details: e.details ?? {}, sensitivity: e.sensitivity ?? 'CLINICAL' });
}
function audit(a: Omit<AuditSeed, 'actorRole' | 'organizationId' | 'hospitalId' | 'actorId'> & { actor?: StaffRow; actorId?: string | null }) {
  audits.push({ ...a, actorId: a.actor?.id ?? a.actorId ?? null, actorRole: a.actor?.role ?? null, organizationId: a.actor?.hospital.orgId ?? null, hospitalId: a.actor?.hospital.id ?? null });
}
function care(patientId: string, hosp: Hosp, by: string, reason: string, when: Date) {
  const k = `${patientId}:${hosp.orgId}`;
  if (!T.care.has(k)) T.care.set(k, { patientId, organizationId: hosp.orgId, reason, establishedById: by, createdAt: when });
}
const staffOf = (h: Hosp, role: Role, dept?: string) => {
  const l = staff.filter((s) => s.hospital === h && s.role === role && (!dept || s.deptCode === dept));
  return l.length ? pick(l) : staff.find((s) => s.hospital === h && s.role === role)!;
};

/** Minimal valid single-page PDF (Helvetica, WinAnsi) — synthetic documents for the demo. */
function makePdf(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[\\()]/g, (c) => `\\${c}`);
  const body = ['BT', '/F1 16 Tf', '50 790 Td', `(${esc(title)}) Tj`, '/F1 10 Tf', '0 -18 Td', '(S7ETNA - document de demonstration, donnees fictives) Tj', ...lines.flatMap((l) => ['0 -16 Td', `(${esc(l)}) Tj`]), 'ET'].join('\n');
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', `<< /Length ${Buffer.byteLength(body, 'latin1')} >>\nstream\n${body}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(Buffer.byteLength(out, 'latin1')); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
function addDocument(patientId: string, hosp: Hosp, by: string, category: Prisma.MedicalDocumentCreateManyInput['category'], title: string, lines: string[], when: Date, source?: { type: string; id: string }) {
  const buf = makePdf(title, lines);
  const key = `${randomUUID()}.bin`;
  writeFileSync(join(DOC_DIR, key), buf);
  const id = randomUUID();
  T.documents.push({ id, patientId, organizationId: hosp.orgId, uploadedById: by, category, title, mimeType: 'application/pdf', sizeBytes: buf.length, storageKey: key, sha256: sha256(buf), sourceType: source?.type, sourceId: source?.id, createdAt: when });
  tl({ patientId, type: 'DOCUMENT_ADDED', occurredAt: when, hosp, actorId: by, resourceType: 'MedicalDocument', resourceId: id, summary: `Document : ${title}`, details: { category } });
}

/* ───────── clinical builders ───────── */
function prescribe(p: PatientRow, hosp: Hosp, doctor: StaffRow, encounterId: string | null, specs: RxSpec[], signedAt: Date, opts: { inpatient?: boolean; nurseDept?: string; until?: Date } = {}) {
  const rxId = randomUUID();
  const start = moroccoYmd(signedAt);
  const maxDays = Math.max(...specs.map((s) => s.days));
  const endAll = moroccoLocalToUtc(addDaysYmd(start, maxDays), '00:00');
  const active = endAll > NOW;
  T.prescriptions.push({ id: rxId, patientId: p.id, encounterId, organizationId: hosp.orgId, hospitalId: hosp.id, prescriberId: doctor.id, status: active ? 'ACTIVE' : 'COMPLETED', signedAt });
  for (const s of specs) {
    const m = medId.get(s.med)!;
    const itemId = randomUUID();
    const endDate = moroccoLocalToUtc(addDaysYmd(start, s.days), '00:00');
    T.items.push({ id: itemId, prescriptionId: rxId, medicationId: m.id, doseAmount: s.dose, doseUnit: s.unit, route: s.route as MedRoute, timesOfDay: s.times, durationDays: s.days, startDate: moroccoLocalToUtc(start, '00:00'), endDate, instructions: s.instructions, status: endDate > NOW ? 'ACTIVE' : 'COMPLETED' });
    if (!opts.inpatient && endDate <= NOW) continue;
    // Doses: inpatients from signature to +24 h (recorded when past); outpatients only the reminder window.
    const from = opts.inpatient ? signedAt : new Date(NOW.getTime() - 6 * 3600000);
    const to = new Date(Math.min(endDate.getTime(), (opts.until ?? new Date(NOW.getTime() + 36 * 3600000)).getTime()));
    for (let d = 0; d <= Math.ceil((to.getTime() - from.getTime()) / 86400000) + 1; d++) {
      const ymd = addDaysYmd(moroccoYmd(from), d);
      for (const t of s.times) {
        const sched = moroccoLocalToUtc(ymd, t);
        if (sched < from || sched > to) continue;
        const doseId = randomUUID();
        const recorded = opts.inpatient && sched.getTime() < NOW.getTime() - 50 * 60000;
        T.doses.push({ id: doseId, prescriptionItemId: itemId, patientId: p.id, hospitalId: hosp.id, scheduledAt: sched, status: recorded ? 'COMPLETED' : 'SCHEDULED', version: recorded ? 2 : 1 });
        if (recorded) {
          const nurse = staffOf(hosp, 'NURSE', opts.nurseDept);
          const roll = rnd();
          const status = roll < 0.88 ? 'ADMINISTERED' : roll < 0.94 ? 'REFUSED' : roll < 0.97 ? 'DELAYED' : 'MISSED';
          const reason = status === 'REFUSED' ? pick(['Patient nauséeux, refuse la prise', 'Refus du patient, médecin informé', 'Patient endormi, refuse d\'être réveillé']) : status === 'DELAYED' ? pick(['Patient au service d\'imagerie', 'Attente du bilan biologique', 'Patient en examen']) : status === 'MISSED' ? 'Patient absent du service (examen), dose non rattrapée sur avis médical' : null;
          const occurredAt = minutes(sched, status === 'DELAYED' ? int(70, 140) : int(-10, 25));
          const admId = randomUUID();
          T.admins.push({ id: admId, doseId, patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, nurseId: nurse.id, status, doseGiven: status === 'ADMINISTERED' || status === 'DELAYED' ? `${s.dose} ${s.unit}` : null, routeGiven: status === 'ADMINISTERED' || status === 'DELAYED' ? (s.route as MedRoute) : null, occurredAt, recordedAt: minutes(occurredAt, int(1, 8)), reason, checks: { patient: true, medication: true, dose: true, route: true, time: true }, acknowledgedWarnings: [], identificationMethod: pick(['NFC', 'NFC', 'QR', 'MEDICAL_ID']) });
          tl({ patientId: p.id, type: 'MEDICATION_ADMINISTRATION', occurredAt, hosp, actorId: nurse.id, resourceType: 'MedicationAdministration', resourceId: admId, summary: `${m.name} ${m.strength} — ${status}`, status, details: { dose: `${s.dose} ${s.unit}`, route: s.route, reason } });
          audit({ occurredAt, actor: nurse, action: 'MEDICATION_ADMINISTRATION_RECORDED', resourceType: 'MedicationAdministration', resourceId: admId, patientId: p.id, metadata: { status } });
        }
      }
    }
  }
  tl({ patientId: p.id, type: 'PRESCRIPTION_ISSUED', occurredAt: signedAt, hosp, actorId: doctor.id, resourceType: 'Prescription', resourceId: rxId, summary: `Ordonnance : ${specs.map((s) => s.med).join(', ')}`, status: active ? 'ACTIVE' : 'COMPLETED' });
  audit({ occurredAt: signedAt, actor: doctor, action: 'PRESCRIPTION_CREATED', resourceType: 'Prescription', resourceId: rxId, patientId: p.id, metadata: { items: specs.length } });
  return rxId;
}

function vitals(p: PatientRow, hosp: Hosp, author: StaffRow, sc: Scenario, when: Date, worse = false) {
  const values: Record<string, number> = {};
  let firstId = '';
  for (const [code, range] of Object.entries(sc.vitals) as [string, [number, number]][]) {
    const r: [number, number] = worse ? range : [range[0], range[0] + (range[1] - range[0]) * 0.6];
    const dec = code === 'TEMPERATURE' || code === 'GLUCOSE' ? 1 : 0;
    const v = num(r, code === 'GLUCOSE' ? 2 : dec);
    values[code] = v;
    const NORMAL: Record<string, [number, number]> = { HEART_RATE: [60, 100], SYSTOLIC_BP: [90, 140], DIASTOLIC_BP: [60, 90], TEMPERATURE: [36.1, 37.8], RESPIRATORY_RATE: [12, 20], SPO2: [95, 100], GLUCOSE: [0.7, 1.1], PAIN_SCORE: [0, 3] };
    const n = NORMAL[code];
    const units: Record<string, string> = { HEART_RATE: 'bpm', SYSTOLIC_BP: 'mmHg', DIASTOLIC_BP: 'mmHg', TEMPERATURE: '°C', RESPIRATORY_RATE: '/min', SPO2: '%', GLUCOSE: 'g/L', PAIN_SCORE: '/10' };
    const id = randomUUID();
    firstId ||= id;
    T.observations.push({ id, patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, authorId: author.id, category: 'VITAL_SIGN', code, valueNumeric: v, unit: units[code], interpretation: n && (v < n[0] || v > n[1]) ? 'ABNORMAL' : 'NORMAL', effectiveAt: when, recordedAt: when });
  }
  if (firstId) {
    const abnormal = T.observations.filter((o) => o.patientId === p.id && o.effectiveAt === when && o.interpretation === 'ABNORMAL').map((o) => o.code);
    tl({ patientId: p.id, type: 'OBSERVATION_RECORDED', occurredAt: when, hosp, actorId: author.id, resourceType: 'Observation', resourceId: firstId, summary: 'Constantes vitales relevées', status: abnormal.length ? 'ATTENTION' : 'ACTIVE', details: { values, abnormal } });
  }
}

function labOrder(p: PatientRow, hosp: Hosp, doctor: StaffRow, encounterId: string | null, sc: Scenario, when: Date, status: 'VALIDATED' | 'REQUESTED' | 'RECEIVED' | 'IN_PROGRESS' | 'RESULTED' = 'VALIDATED') {
  if (!sc.labs.length) return;
  const id = randomUUID();
  const tech = staffOf(hosp, 'LAB_TECHNICIAN');
  const codes = sc.labs.map((l) => l.code);
  const resultedAt = minutes(when, int(120, 360));
  const validatedAt = minutes(resultedAt, int(20, 180));
  T.labOrders.push({ id, patientId: p.id, encounterId, organizationId: hosp.orgId, hospitalId: hosp.id, requestedById: doctor.id, testCodes: codes, priority: chance(0.25) ? 'URGENT' : 'ROUTINE', clinicalInfo: sc.diagnosis.description, status, requestedAt: when, receivedAt: status === 'REQUESTED' ? null : minutes(when, 30), receivedById: status === 'REQUESTED' ? null : tech?.id, resultedAt: ['RESULTED', 'VALIDATED'].includes(status) ? resultedAt : null, validatedAt: status === 'VALIDATED' ? validatedAt : null, validatedById: status === 'VALIDATED' ? doctor.id : null, version: { REQUESTED: 1, RECEIVED: 2, IN_PROGRESS: 3, RESULTED: 4, VALIDATED: 5 }[status] });
  tl({ patientId: p.id, type: 'LAB_ORDERED', occurredAt: when, hosp, actorId: doctor.id, resourceType: 'LaboratoryOrder', resourceId: id, summary: `Demande d'examens : ${codes.map((c) => labName.get(c)!.name).join(', ')}` });
  if (!['RESULTED', 'VALIDATED'].includes(status) || !tech) return;
  const lines: string[] = [];
  for (const l of sc.labs) {
    const ref = labName.get(l.code)!;
    const v = num(l.range, l.decimals ?? 0);
    const flag = v < ref.referenceLow ? 'LOW' : v > ref.referenceHigh ? 'HIGH' : 'NORMAL';
    T.labResults.push({ orderId: id, testCode: l.code, testName: ref.name, value: String(v).replace('.', ','), unit: ref.unit, referenceRange: `${ref.referenceLow}–${ref.referenceHigh}`, flag, enteredById: tech.id, enteredAt: resultedAt });
    lines.push(`${ref.name} : ${String(v).replace('.', ',')} ${ref.unit}   (ref. ${ref.referenceLow}-${ref.referenceHigh})${flag !== 'NORMAL' ? `  ${flag}` : ''}`);
  }
  if (status === 'VALIDATED') {
    tl({ patientId: p.id, type: 'LAB_RESULT_PUBLISHED', occurredAt: validatedAt, hosp, actorId: doctor.id, resourceType: 'LaboratoryOrder', resourceId: id, summary: `Résultats publiés (${sc.labs.length})`, details: { abnormal: lines.filter((x) => /HIGH|LOW/.test(x)).length } });
    audit({ occurredAt: validatedAt, actor: doctor, action: 'LAB_RESULT_VALIDATED', resourceType: 'LaboratoryOrder', resourceId: id, patientId: p.id });
    if (chance(0.55)) addDocument(p.id, hosp, tech.id, 'LAB_REPORT', `Compte rendu de biologie — ${moroccoYmd(validatedAt)}`, [`Patient : ${p.firstName} ${p.lastName} - ${p.medicalId}`, `Prescripteur : ${doctor.name}`, '', ...lines], validatedAt, { type: 'LAB_ORDER', id });
    if (p.userId) T.notifications.push({ userId: p.userId, kind: 'LAB_RESULT_AVAILABLE', title: 'S7ETNA', body: 'De nouveaux résultats sont disponibles dans votre dossier.', link: '/record', patientId: p.id, createdAt: validatedAt, readAt: validatedAt < at(3, '00:00') ? validatedAt : null });
    if (validatedAt > at(4, '00:00')) T.notifications.push({ userId: doctor.id, kind: 'LAB_RESULT_AVAILABLE', title: 'Résultats disponibles', body: 'Des résultats de laboratoire que vous avez demandés sont disponibles.', link: `/patients/${p.id}`, patientId: p.id, createdAt: validatedAt });
  }
}

interface PatientRow { id: string; medicalId: string; firstName: string; lastName: string; sex: 'MALE' | 'FEMALE'; dob: Date; hosp: Hosp; userId?: string; scenarios: Scenario[] }

function consultation(p: PatientRow, hosp: Hosp, sc: Scenario, when: Date, idx: number, opts: { diagnose: boolean; prescribe: boolean; lab: boolean }) {
  const doctor = staffOf(hosp, 'DOCTOR', sc.dept);
  const encId = randomUUID();
  const dep = hosp.depts.get(sc.dept)!;
  const end = minutes(when, int(15, 35));
  T.encounters.push({ id: encId, patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, departmentId: dep.id, practitionerId: doctor.id, type: idx === 0 ? 'CONSULTATION' : 'FOLLOW_UP', status: 'COMPLETED', chiefComplaint: pick(sc.complaints), findings: pick(sc.findings), treatmentPlan: sc.plan, followUp: sc.followUp, dietaryInstructions: sc.dietary, startedAt: when, completedAt: end, version: 3 });
  T.appointments.push({ patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, departmentId: dep.id, practitionerId: doctor.id, startsAt: when, durationMin: 20, reason: idx === 0 ? 'Première consultation' : 'Consultation de suivi', status: 'COMPLETED', bookedById: staffOf(hosp, 'RECEPTIONIST').id, checkedInAt: minutes(when, -10), createdAt: minutes(when, -int(3, 20) * 1440) });
  tl({ patientId: p.id, type: 'ENCOUNTER_COMPLETED', occurredAt: when, hosp, actorId: doctor.id, resourceType: 'Encounter', resourceId: encId, summary: `Consultation — ${dep.name}`, details: { type: idx === 0 ? 'CONSULTATION' : 'FOLLOW_UP' } });
  audit({ occurredAt: when, actor: doctor, action: 'ENCOUNTER_COMPLETED', resourceType: 'Encounter', resourceId: encId, patientId: p.id });
  vitals(p, hosp, staffOf(hosp, 'NURSE', sc.dept) ?? doctor, sc, minutes(when, -5), idx === 0);
  if (opts.diagnose) {
    const dxId = randomUUID();
    T.diagnoses.push({ id: dxId, patientId: p.id, encounterId: encId, organizationId: hosp.orgId, authorId: doctor.id, code: sc.diagnosis.code, description: sc.diagnosis.description, verification: 'PROFESSIONALLY_VERIFIED', recordedAt: minutes(when, 12) });
    tl({ patientId: p.id, type: 'DIAGNOSIS_RECORDED', occurredAt: minutes(when, 12), hosp, actorId: doctor.id, resourceType: 'Diagnosis', resourceId: dxId, summary: `${sc.diagnosis.code} — ${sc.diagnosis.description}` });
  }
  if (chance(0.35)) T.notes.push({ patientId: p.id, encounterId: encId, organizationId: hosp.orgId, authorId: doctor.id, authorRole: 'DOCTOR', kind: 'CLINICAL', content: `${pick(sc.findings)} ${sc.plan}`, recordedAt: minutes(when, 18) });
  if (opts.prescribe && sc.rx.length && !sc.admission) prescribe(p, hosp, doctor, encId, sc.rx, minutes(when, 15));
  if (opts.lab) labOrder(p, hosp, doctor, encId, sc, minutes(when, 16));
  if (idx === 0 && chance(0.4)) addDocument(p.id, hosp, doctor.id, 'CONSULTATION_REPORT', `Compte rendu de consultation — ${dep.name}`, [`Patient : ${p.firstName} ${p.lastName} - ${p.medicalId}`, `Médecin : ${doctor.name}`, `Motif : ${sc.complaints[0]}`, `Diagnostic : ${sc.diagnosis.code} ${sc.diagnosis.description}`, `Conduite à tenir : ${sc.plan}`, `Suivi : ${sc.followUp}`], end, { type: 'ENCOUNTER', id: encId });
  care(p.id, hosp, doctor.id, 'CONSULTATION', when);
  return { doctor, encId };
}

function admit(p: PatientRow, hosp: Hosp, sc: Scenario, admittedAt: Date, dischargedAt: Date | null, attending?: StaffRow) {
  const dep = hosp.depts.get(sc.dept)!;
  const bed = dep.beds.find((b) => !occupiedBeds.has(b.id) || dischargedAt);
  if (!bed || !sc.admission) return false;
  if (!dischargedAt) occupiedBeds.add(bed.id);
  const doctor = attending ?? staffOf(hosp, 'DOCTOR', sc.dept);
  const reception = staffOf(hosp, 'RECEPTIONIST');
  const admId = randomUUID();
  const encId = randomUUID();
  T.admissions.push({ id: admId, patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, departmentId: dep.id, attendingId: doctor.id, admittedById: reception.id, reason: sc.admission.reason, status: dischargedAt ? 'DISCHARGED' : 'ADMITTED', admittedAt, dischargedAt, dischargedById: dischargedAt ? reception.id : null });
  T.bedAssign.push({ admissionId: admId, bedId: bed.id, startAt: admittedAt, endAt: dischargedAt });
  T.encounters.push({ id: encId, patientId: p.id, organizationId: hosp.orgId, hospitalId: hosp.id, departmentId: dep.id, practitionerId: doctor.id, type: 'INPATIENT', status: dischargedAt ? 'COMPLETED' : 'IN_PROGRESS', chiefComplaint: sc.admission.reason, findings: pick(sc.findings), treatmentPlan: sc.plan, startedAt: admittedAt, completedAt: dischargedAt });
  const dxId = randomUUID();
  T.diagnoses.push({ id: dxId, patientId: p.id, encounterId: encId, organizationId: hosp.orgId, authorId: doctor.id, code: sc.diagnosis.code, description: sc.diagnosis.description, verification: 'PROFESSIONALLY_VERIFIED', recordedAt: minutes(admittedAt, 40) });
  tl({ patientId: p.id, type: 'ADMITTED', occurredAt: admittedAt, hosp, actorId: reception.id, resourceType: 'HospitalAdmission', resourceId: admId, summary: `Admission — ${dep.name}, lit ${bed.label}`, sensitivity: 'ADMINISTRATIVE', details: { department: dep.name, bed: bed.label } });
  tl({ patientId: p.id, type: 'DIAGNOSIS_RECORDED', occurredAt: minutes(admittedAt, 40), hosp, actorId: doctor.id, resourceType: 'Diagnosis', resourceId: dxId, summary: `${sc.diagnosis.code} — ${sc.diagnosis.description}` });
  audit({ occurredAt: admittedAt, actor: reception, action: 'PATIENT_ADMITTED', resourceType: 'HospitalAdmission', resourceId: admId, patientId: p.id });
  const end = dischargedAt ?? NOW;
  prescribe(p, hosp, doctor, encId, sc.rx.map((r) => ({ ...r, days: Math.max(r.days, Math.ceil((end.getTime() - admittedAt.getTime()) / 86400000) + 2) })), minutes(admittedAt, 60), { inpatient: true, nurseDept: sc.dept, until: dischargedAt ?? undefined });
  labOrder(p, hosp, doctor, encId, sc, minutes(admittedAt, 50));
  // Nursing round: vitals morning and evening, nursing observations.
  for (let t = new Date(admittedAt.getTime() + 3 * 3600000); t < end; t = new Date(t.getTime() + 12 * 3600000)) {
    const nurse = staffOf(hosp, 'NURSE', sc.dept);
    vitals(p, hosp, nurse, sc, t, t.getTime() - admittedAt.getTime() < 36 * 3600000);
    const noteId = randomUUID();
    const text = sc.nursing.length ? pick(sc.nursing) : 'Patient calme, pas de plainte particulière.';
    T.notes.push({ id: noteId, patientId: p.id, organizationId: hosp.orgId, authorId: nurse.id, authorRole: 'NURSE', kind: 'NURSING', content: text, recordedAt: minutes(t, 10) });
    tl({ patientId: p.id, type: 'NURSING_NOTE_ADDED', occurredAt: minutes(t, 10), hosp, actorId: nurse.id, resourceType: 'ClinicalNote', resourceId: noteId, summary: 'Observation infirmière', details: { excerpt: text } });
  }
  T.notifications.push({ userId: doctor.id, kind: 'CARE_TEAM_UPDATE', title: 'Nouvelle admission', body: `Un patient vous a été assigné en ${dep.name}.`, link: `/patients/${p.id}`, patientId: p.id, createdAt: admittedAt, readAt: dischargedAt ? admittedAt : null });
  care(p.id, hosp, reception.id, 'ADMISSION', admittedAt);
  if (dischargedAt) {
    T.discharges.push({ admissionId: admId, authorId: doctor.id, treatmentSummary: sc.admission.summary, recommendations: sc.admission.recommendations, followUp: sc.followUp, dietaryInstructions: sc.dietary, createdAt: minutes(dischargedAt, -90) });
    tl({ patientId: p.id, type: 'DISCHARGED', occurredAt: dischargedAt, hosp, actorId: reception.id, resourceType: 'HospitalAdmission', resourceId: admId, summary: `Sortie — ${dep.name}`, sensitivity: 'ADMINISTRATIVE' });
    audit({ occurredAt: dischargedAt, actor: reception, action: 'PATIENT_DISCHARGED', resourceType: 'HospitalAdmission', resourceId: admId, patientId: p.id });
    addDocument(p.id, hosp, doctor.id, 'DISCHARGE_SUMMARY', `Résumé de sortie — ${dep.name}`, [`Patient : ${p.firstName} ${p.lastName} - ${p.medicalId}`, `Séjour : ${moroccoYmd(admittedAt)} au ${moroccoYmd(dischargedAt)}`, `Médecin responsable : ${doctor.name}`, `Motif : ${sc.admission.reason}`, `Synthèse : ${sc.admission.summary}`, `Recommandations : ${sc.admission.recommendations}`], dischargedAt, { type: 'DISCHARGE_SUMMARY', id: admId });
    if (p.userId) T.notifications.push({ userId: p.userId, kind: 'DISCHARGE', title: 'S7ETNA', body: 'Votre résumé de sortie est disponible dans votre dossier.', link: '/record', patientId: p.id, createdAt: dischargedAt, readAt: dischargedAt });
  }
  return true;
}

/* ───────── main ───────── */
async function main() {
  if (await prisma.organization.count()) {
    console.log('Database already seeded — run `pnpm db:reset` to rebuild the demonstration environment.');
    return;
  }
  mkdirSync(DOC_DIR, { recursive: true });
  const pw = await hashPassword(DEMO_PASSWORD);

  // Upsert: migrations may already have inserted some permission codes.
  for (const code of Object.values(PERMISSIONS)) await prisma.permissionDef.upsert({ where: { code }, create: { code, description: code }, update: {} });
  for (const [role, perms] of Object.entries(ROLE_PERMISSIONS)) await prisma.roleDef.create({ data: { role: role as Role, label: role, permissions: { create: perms.map((permissionCode) => ({ permissionCode })) } } });

  // Establishments, departments, rooms, beds
  for (const h of HOSPITALS) {
    const org = await prisma.organization.create({ data: h.org });
    const hosp = await prisma.hospital.create({ data: { organizationId: org.id, name: h.name, code: h.code, city: h.city, region: h.region, phone: h.phone, type: h.type, address: h.address, email: h.email } });
    const row: Hosp = { id: hosp.id, orgId: org.id, key: h.key, name: h.name, city: h.city, nearby: h.nearby, depts: new Map() };
    for (const d of h.departments) {
      const dep = await prisma.department.create({ data: { hospitalId: hosp.id, name: d.name, code: d.code, floor: d.floor, description: d.description, phoneExt: d.ext } });
      const beds: { id: string; label: string }[] = [];
      for (let r = 1; r <= d.rooms; r++) {
        const number = `${d.floor === 'RDC' ? 'U' : d.floor}${String(r).padStart(2, '0')}${d.code === 'URG' ? '' : ''}`.replace('-', 'S');
        const room = await prisma.room.create({ data: { hospitalId: hosp.id, departmentId: dep.id, number: `${d.code}-${number}`, beds: { create: Array.from({ length: d.bedsPerRoom }, (_, i) => ({ label: String.fromCharCode(65 + i) })) } }, include: { beds: true } });
        beds.push(...room.beds.map((b) => ({ id: b.id, label: `${room.number}-${b.label}` })));
      }
      row.depts.set(d.code, { id: dep.id, name: d.name, beds });
    }
    hospitals.set(h.key, row);
  }

  // Staff
  for (const s of STAFF) {
    const h = hospitals.get(s.hospital)!;
    const email = `${normalizeName(s.first)}.${normalizeName(s.last)}@${{ OUJ: 'chu-oujda', CAS: 'atlas', RBA: 'ibnsina' }[s.hospital]}.demo`;
    const displayName = s.role === 'DOCTOR' ? `Dr ${s.first} ${s.last}` : `${s.first} ${s.last}`;
    const u = await prisma.user.create({ data: { email, displayName, passwordHash: pw, phone: phone(), isDemo: !!s.username, demoUsername: s.username, lastLoginAt: at(int(0, 3), hhmm(int(7, 10), int(0, 59))), roles: { create: { role: s.role } } } });
    const dep = s.dept ? h.depts.get(s.dept) : undefined;
    await prisma.hospitalStaff.create({ data: { userId: u.id, hospitalId: h.id, departmentId: dep?.id, role: s.role, title: s.title, emergencyCapable: !!s.emergency } });
    if (s.role === 'DOCTOR' || s.role === 'NURSE') await prisma.practitioner.create({ data: { userId: u.id, specialty: s.specialty ?? s.title, licenseNumber: s.role === 'DOCTOR' ? `CNOM-${s.hospital}-${int(10000, 39999)}` : null } });
    if (s.head && dep) await prisma.department.update({ where: { id: dep.id }, data: { headUserId: u.id } });
    staff.push({ id: u.id, role: s.role, hospital: h, deptCode: s.dept, deptId: dep?.id, name: displayName });
  }
  const platform = await prisma.user.create({ data: { email: 'operations@s7etna.demo', displayName: 'Équipe Plateforme S7ETNA', passwordHash: pw, isDemo: true, demoUsername: 'platform', roles: { create: { role: 'PLATFORM_ADMIN' } } } });

  // Catalogues
  for (const [name, activeIngredient, allergyKeys, form, strength, defaultRoute, atcCode, warnings] of MEDICATIONS) {
    const m = await prisma.medicationCatalog.create({ data: { name, activeIngredient, allergyKeys, form, strength, defaultRoute, atcCode, warnings } });
    medId.set(name, { id: m.id, name, strength });
  }
  await prisma.labTestCatalog.createMany({ data: LAB_TESTS });
  await seedKnowledge();

  // Patients (120): the first 40 follow a balanced scenario plan, the rest are drawn from it
  const OUJ = hospitals.get('OUJ')!, CAS = hospitals.get('CAS')!, RBA = hospitals.get('RBA')!;
  const deptHosp = (code: string): Hosp[] => [...hospitals.values()].filter((h) => h.depts.has(code));
  const used = new Set<string>(['Youssef El Amrani', 'Youssef Amrani']);
  const patients: PatientRow[] = [];
  const BLOOD: [string, number][] = [['O+', 0.4], ['A+', 0.3], ['B+', 0.14], ['AB+', 0.04], ['O-', 0.06], ['A-', 0.03], ['B-', 0.02], ['AB-', 0.01]];
  const blood = () => { let x = rnd(); for (const [b, w] of BLOOD) { if ((x -= w) <= 0) return b; } return 'O+'; };
  const scenarioPlan: string[] = [
    'ic', 'ic', 'ic', 'hta', 'hta', 'hta', 'hta', 'diabete', 'diabete', 'diabete', 'diabete', 'pneumopathie', 'pneumopathie', 'pneumopathie',
    'asthme', 'asthme', 'asthme', 'epilepsie', 'epilepsie', 'migraine', 'migraine', 'bronchiolite', 'bronchiolite', 'otite', 'otite', 'appendicite', 'appendicite', 'appendicite',
    'grossesse', 'grossesse', 'grossesse', 'hypothyroidie', 'hypothyroidie', 'gastrite', 'gastrite', 'avc', 'avc', 'hta', 'diabete', 'gastrite',
  ];

  for (let i = 0; i < 120; i++) {
    const special = i === 0 ? 'fatima' : i === 1 ? 'ahmed' : null;
    const scenarioKey = special === 'fatima' ? 'asthme' : special === 'ahmed' ? 'ic' : i < scenarioPlan.length ? scenarioPlan[i] : pick(scenarioPlan);
    const base = SCENARIOS.find((x) => x.key === scenarioKey);
    if (!base) throw new Error(`Unknown scenario ${scenarioKey}`);
    // Fatima's asthma is followed by her GP at the Casablanca clinic (no pulmonology department there).
    const sc = special === 'fatima' ? { ...base, dept: 'MG' } : base;
    const sex: 'MALE' | 'FEMALE' = special === 'fatima' ? 'FEMALE' : special === 'ahmed' ? 'MALE' : sc.sex ?? (chance(0.5) ? 'MALE' : 'FEMALE');
    let first = '', last = '';
    do { first = pick(sex === 'MALE' ? MALE : FEMALE); last = pick(LAST); } while (used.has(`${first} ${last}`));
    if (special === 'fatima') { first = 'Fatima Zahra'; last = 'El Idrissi'; }
    if (special === 'ahmed') { first = 'Ahmed'; last = 'Benjelloun'; }
    used.add(`${first} ${last}`);
    const age = special === 'fatima' ? 39 : special === 'ahmed' ? 67 : int(sc.ageRange[0], sc.ageRange[1]);
    const dob = new Date(Date.UTC(NOW.getUTCFullYear() - age, int(0, 11), int(1, 28)));
    const homeCandidates = special === 'fatima' ? [CAS] : special === 'ahmed' ? [OUJ] : deptHosp(sc.dept);
    const hosp = homeCandidates.includes(OUJ) && chance(0.6) ? OUJ : pick(homeCandidates);
    const id = randomUUID();
    const medicalId = generateMedicalId(PREFIX, COUNTRY);
    const registeredAt = at(int(200, 700), hhmm(int(8, 16), int(0, 59)));
    const reception = staffOf(hosp, 'RECEPTIONIST');
    const bt = chance(0.85) ? blood() : null;
    const insurance = age < 18 ? pick(['AMO', 'CNOPS', 'AMO Tadamon']) : pick(['AMO', 'AMO', 'CNOPS', 'CNSS', 'AMO Tadamon', 'Mutuelle privée']);
    let userId: string | undefined;
    if (special) {
      const u = await prisma.user.create({ data: { email: special === 'fatima' ? 'fatima.elidrissi@patient.demo' : 'ahmed.benjelloun@patient.demo', displayName: `${first} ${last}`, passwordHash: pw, isDemo: true, demoUsername: special === 'fatima' ? 'patient' : 'patient-ahmed', roles: { create: { role: 'PATIENT' } } } });
      userId = u.id;
    }
    await prisma.patient.create({
      data: {
        id, medicalId, firstName: first, lastName: last.toUpperCase(), firstNameAr: null, lastNameAr: AR_LAST[last] ?? null, searchName: normalizeName(first + last),
        dateOfBirth: dob, sex, phone: phone(), email: special ? undefined : chance(0.4) ? `${normalizeName(first)}.${normalizeName(last)}${int(1, 99)}@mail.demo` : null,
        addressLine: `${int(1, 220)}, ${pick(['Bd Mohammed V', 'Rue Ibn Khaldoun', 'Av. Hassan II', 'Hay Al Qods', 'Lotissement Al Massira', 'Rue Abou Bakr Essedik', 'Quartier Lazaret'])}`,
        city: pick(hosp.nearby), preferredLanguage: chance(0.2) ? 'ar' : 'fr', bloodType: bt, bloodTypeVerification: bt ? (chance(0.8) ? 'PROFESSIONALLY_VERIFIED' : 'PATIENT_REPORTED') : null,
        insuranceProvider: insurance, insuranceMasked: `•••• ${int(1000, 9999)}`, occupation: age < 18 ? 'Élève' : pick(['Enseignant(e)', 'Commerçant(e)', 'Fonctionnaire', 'Retraité(e)', 'Agriculteur', 'Artisan', 'Sans emploi', 'Ingénieur(e)', 'Infirmier(e)', 'Chauffeur']),
        registeredById: reception.id, registeredAtHospitalId: hosp.id, createdAt: registeredAt, userId,
        emergencyContacts: { create: { name: `${pick(sex === 'MALE' ? FEMALE : MALE)} ${last}`, relationship: age < 18 ? pick(['Mère', 'Père']) : pick(['Conjoint(e)', 'Fils', 'Fille', 'Frère', 'Sœur']), phone: phone() } },
        identifiers: age >= 18 ? { create: { system: 'CIN', valueHash: hmac(PEPPER, `CIN:${String.fromCharCode(65 + int(0, 25))}${String.fromCharCode(65 + int(0, 25))}${int(100000, 999999)}${i}`), masked: `•••${int(100, 999)}` } } : undefined,
        consents: { create: { scope: 'NETWORK_SHARING', granted: special ? true : chance(0.85), recordedById: reception.id, createdAt: registeredAt } },
      },
    });
    const p: PatientRow = { id, medicalId, firstName: first, lastName: last.toUpperCase(), sex, dob, hosp, userId, scenarios: [sc] };
    patients.push(p);
    care(id, hosp, reception.id, 'REGISTRATION', registeredAt);
    tl({ patientId: id, type: 'PATIENT_REGISTERED', occurredAt: registeredAt, hosp, actorId: reception.id, resourceType: 'Patient', resourceId: id, summary: 'Patient enregistré', sensitivity: 'ADMINISTRATIVE', details: { medicalId } });
    audit({ occurredAt: registeredAt, actor: staff.find((s) => s.id === reception.id), action: 'PATIENT_REGISTERED', resourceType: 'Patient', resourceId: id, patientId: id });

    // Allergies & background
    const author = staffOf(hosp, 'DOCTOR');
    const allergyPool: [string, string, string, 'LOW' | 'MODERATE' | 'HIGH', number][] = [
      ['Pénicilline', 'penicilline', 'Urticaire généralisée', 'HIGH', 0.12], ['AINS (ibuprofène)', 'ains', 'Bronchospasme', 'HIGH', 0.05], ['Iode (produits de contraste)', 'iode', 'Prurit, érythème', 'MODERATE', 0.04],
      ['Pollens', 'pollen', 'Rhinite saisonnière', 'LOW', 0.1], ['Arachide', 'arachide', 'Œdème labial', 'HIGH', 0.03], ['Sulfamides', 'sulfamide', 'Éruption cutanée', 'MODERATE', 0.03],
    ];
    for (const [substance, key, reaction, severity, prob] of allergyPool) {
      if (special === 'fatima' ? key === 'penicilline' || key === 'arachide' : chance(prob)) {
        const reported = key === 'pollen' || key === 'arachide';
        T.allergies.push({ patientId: id, organizationId: reported ? null : hosp.orgId, authorId: reported && userId ? userId : author.id, substance, substanceKey: key, reaction, severity, verification: reported ? 'PATIENT_REPORTED' : 'PROFESSIONALLY_VERIFIED', recordedAt: minutes(registeredAt, 30) });
      }
    }
    if (sc.condition) T.conditions.push({ patientId: id, organizationId: hosp.orgId, authorId: author.id, name: sc.condition.name, code: sc.condition.code, category: 'CHRONIC', severity: sc.condition.severity, verification: 'PROFESSIONALLY_VERIFIED', onsetDate: at(int(400, 2500), '12:00'), recordedAt: minutes(registeredAt, 40) });
    if (age > 40 && chance(0.35)) T.conditions.push({ patientId: id, organizationId: hosp.orgId, authorId: author.id, name: pick(['Appendicectomie (antécédent)', 'Cholécystectomie (antécédent)', 'Césarienne (antécédent)', 'Fracture du poignet opérée']), category: 'SURGICAL_HISTORY', severity: 'LOW', verification: 'PATIENT_REPORTED', emergencyRelevant: false, recordedAt: minutes(registeredAt, 45) });
    if (chance(0.3)) T.conditions.push({ patientId: id, organizationId: hosp.orgId, authorId: author.id, name: pick(['Diabète chez la mère', 'Hypertension chez le père', 'Cardiopathie ischémique familiale', 'Cancer du sein familial']), category: 'FAMILY_HISTORY', severity: 'LOW', verification: 'PATIENT_REPORTED', emergencyRelevant: false, recordedAt: minutes(registeredAt, 46) });
    if (age > 18 && chance(0.25)) T.conditions.push({ patientId: id, organizationId: hosp.orgId, authorId: author.id, name: pick(['Tabagisme actif (10 PA)', 'Surpoids (IMC 28)', 'Sédentarité']), category: 'RISK_FACTOR', severity: 'MODERATE', verification: 'PROFESSIONALLY_VERIFIED', emergencyRelevant: false, recordedAt: minutes(registeredAt, 47) });
  }

  // Clinical history
  for (const p of patients) {
    const sc = p.scenarios[0];
    const chronic = !!sc.condition || ['grossesse', 'hta', 'diabete'].includes(sc.key);
    const visits = chronic ? int(2, 4) : int(1, 2);
    const span = chronic ? 520 : 200;
    let last = 0;
    for (let v = 0; v < visits; v++) {
      // The latest follow-up of a chronic patient is recent, so the current treatment is active.
      const daysAgo = chronic && v === visits - 1 ? int(8, 55) : Math.max(3, Math.round(span - (span / visits) * v - int(0, 25)));
      last = daysAgo;
      consultation(p, p.hosp, sc, at(daysAgo, hhmm(int(8, 15), pick([0, 20, 40]))), v, { diagnose: v === 0, prescribe: v === 0 || v === visits - 1, lab: v === 0 || chance(0.5) });
    }
    void last;
  }
  // Fatima: also followed at Casablanca for hypothyroidism (second scenario, same organisation).
  const fatima = patients[0];
  const hypo = SCENARIOS.find((s) => s.key === 'hypothyroidie')!;
  consultation(fatima, CAS, hypo, at(48, '10:20'), 0, { diagnose: true, prescribe: true, lab: true });
  T.conditions.push({ patientId: fatima.id, organizationId: CAS.orgId, authorId: staffOf(CAS, 'DOCTOR', 'MG').id, name: hypo.condition!.name, code: hypo.condition!.code, category: 'CHRONIC', severity: 'LOW', verification: 'PROFESSIONALLY_VERIFIED', recordedAt: at(48, '10:40') });

  // Admissions: current inpatients (incl. Dr El Mansouri's cardiology patients) and past stays.
  const drKarim = staff.find((s) => s.role === 'DOCTOR' && s.deptCode === 'CARD' && s.hospital === OUJ)!;
  const ahmed = patients[1];
  admit(ahmed, OUJ, ahmed.scenarios[0], at(3, '16:40'), null, drKarim);
  let current = 1, past = 0;
  const currentBy = new Map<string, number>([['OUJ', 1]]);
  for (const p of patients.slice(2)) {
    const sc = p.scenarios[0];
    if (!sc.admission) continue;
    const h = p.hosp.depts.get(sc.dept)?.beds.length ? p.hosp : OUJ.depts.get(sc.dept)?.beds.length ? OUJ : null;
    if (!h) continue;
    const cap = { OUJ: 18, CAS: 6, RBA: 10 }[h.key as 'OUJ' | 'CAS' | 'RBA'];
    if ((currentBy.get(h.key) ?? 0) < cap && (chance(0.8) || sc.key === 'ic')) {
      if (admit(p, h, sc, at(int(1, 5), hhmm(int(9, 19), int(0, 59))), null, sc.dept === 'CARD' && h === OUJ ? drKarim : undefined)) { current++; currentBy.set(h.key, (currentBy.get(h.key) ?? 0) + 1); }
    } else {
      const start = chance(0.6) ? int(4, 60) : int(61, 240);
      if (admit(p, h, sc, at(start, hhmm(int(9, 19))), at(start - int(2, 7), hhmm(int(10, 15))))) past++;
    }
    // Chronic cardiac, stroke and respiratory patients also have an older stay.
    if (['ic', 'avc', 'pneumopathie'].includes(sc.key)) {
      const start = int(300, 520);
      if (admit(p, h, sc, at(start, hhmm(int(9, 19))), at(start - int(3, 8), hhmm(int(10, 15))))) past++;
    }
  }
  // Extra cardiology inpatients for the demo cardiologist and nurse (HTA crisis follow-up).
  for (const p of patients.filter((x) => x.scenarios[0].key === 'hta' && x.hosp === OUJ).slice(0, 2)) {
    admit(p, OUJ, { ...p.scenarios[0], admission: { reason: 'Poussée hypertensive avec céphalées', summary: 'Contrôle tensionnel obtenu.', recommendations: 'Automesure tensionnelle.' }, rx: [...p.scenarios[0].rx, { med: 'Cozaar', dose: 50, unit: 'mg', route: 'ORAL', times: ['20:00'], days: 30 }] }, at(int(1, 2), '11:15'), null, drKarim);
  }

  // A busy last month: every doctor runs clinics on working days (follow-ups of their own patients).
  const seenThisMonth = new Map<string, number>();
  for (const d of staff.filter((s) => s.role === 'DOCTOR' && s.deptCode)) {
    const own = patients.filter((p) => p.hosp === d.hospital && p.scenarios[0].dept === d.deptCode);
    const pool = own.length ? own : patients.filter((p) => p.hosp === d.hospital);
    if (!pool.length) continue;
    for (let day = 1; day <= 30; day++) {
      const ymd = addDaysYmd(TODAY, -day);
      const wd = new Date(`${ymd}T12:00:00Z`).getUTCDay();
      if (wd === 0 || wd === 6) continue;
      for (let k = 0; k < int(1, 3); k++) {
        // At most two recent visits per patient; referrals across specialties within the facility are allowed.
        const ok = (x: PatientRow) => (seenThisMonth.get(x.id) ?? 0) < 2;
        const candidates = pool.filter(ok).length ? pool.filter(ok) : patients.filter((x) => x.hosp === d.hospital && ok(x));
        if (!candidates.length) continue;
        const p = pick(candidates);
        seenThisMonth.set(p.id, (seenThisMonth.get(p.id) ?? 0) + 1);
        const sc = { ...p.scenarios[0], dept: d.deptCode! };
        if (!d.hospital.depts.has(sc.dept)) continue;
        consultation(p, d.hospital, sc, at(day, hhmm(int(8, 16), pick([0, 20, 40]))), 1, { diagnose: false, prescribe: chance(0.3), lab: chance(0.25) });
      }
    }
  }

  // Appointments: today, upcoming, no-shows and cancellations
  const doctors = staff.filter((s) => s.role === 'DOCTOR');
  const todaySlots = ['08:30', '09:00', '09:20', '09:40', '10:00', '10:20', '10:40', '11:00', '11:20', '14:00', '14:20', '14:40', '15:00', '15:20', '15:40', '16:00'];
  const nowMor = moroccoLocalToUtc(TODAY, '00:00');
  for (const d of doctors) {
    const count = d === drKarim ? 9 : int(3, 6);
    const pool = patients.filter((p) => p.hosp === d.hospital);
    const slots = [...todaySlots].sort(() => rnd() - 0.5).slice(0, count).sort();
    for (const s of slots) {
      const p = pick(pool.length ? pool : patients);
      const startsAt = moroccoLocalToUtc(TODAY, s);
      const past = startsAt < NOW;
      const status = past ? (chance(0.7) ? 'COMPLETED' : chance(0.6) ? 'CHECKED_IN' : 'NO_SHOW') : chance(0.15) ? 'CHECKED_IN' : 'BOOKED';
      T.appointments.push({ patientId: p.id, organizationId: d.hospital.orgId, hospitalId: d.hospital.id, departmentId: d.deptId, practitionerId: d.id, startsAt, durationMin: 20, reason: pick(p.scenarios[0].complaints), status, bookedById: staffOf(d.hospital, 'RECEPTIONIST').id, checkedInAt: status === 'CHECKED_IN' || status === 'COMPLETED' ? minutes(startsAt, -12) : null, createdAt: minutes(nowMor, -int(2, 20) * 1440) });
      care(p.id, d.hospital, d.id, 'APPOINTMENT', minutes(nowMor, -1440));
    }
    for (let k = 0; k < (d === drKarim ? 6 : 3); k++) {
      const p = pick(pool.length ? pool : patients);
      const startsAt = moroccoLocalToUtc(addDaysYmd(TODAY, int(1, 35)), pick(todaySlots));
      if (new Date(startsAt).getUTCDay() % 6 === 0) continue;
      T.appointments.push({ patientId: p.id, organizationId: d.hospital.orgId, hospitalId: d.hospital.id, departmentId: d.deptId, practitionerId: d.id, startsAt, durationMin: 20, reason: 'Consultation de suivi', status: 'BOOKED', bookedById: staffOf(d.hospital, 'RECEPTIONIST').id, createdAt: minutes(NOW, -int(1, 10) * 1440) });
      tl({ patientId: p.id, type: 'APPOINTMENT_BOOKED', occurredAt: minutes(NOW, -int(1, 5) * 1440), hosp: d.hospital, actorId: staffOf(d.hospital, 'RECEPTIONIST').id, resourceType: 'Appointment', resourceId: randomUUID(), summary: 'Rendez-vous programmé', sensitivity: 'ADMINISTRATIVE', details: { startsAt: startsAt.toISOString() } });
    }
    for (let k = 0; k < 2; k++) {
      const p = pick(pool.length ? pool : patients);
      const startsAt = moroccoLocalToUtc(addDaysYmd(TODAY, -int(5, 90)), pick(todaySlots));
      T.appointments.push({ patientId: p.id, organizationId: d.hospital.orgId, hospitalId: d.hospital.id, departmentId: d.deptId, practitionerId: d.id, startsAt, durationMin: 20, reason: 'Consultation de suivi', status: k ? 'NO_SHOW' : 'CANCELLED', cancelledAt: k ? null : minutes(startsAt, -1440), cancelReason: k ? null : pick(['Annulé par le patient', 'Indisponibilité du praticien']), bookedById: staffOf(d.hospital, 'RECEPTIONIST').id, createdAt: minutes(startsAt, -10 * 1440) });
    }
  }
  // Fatima's upcoming follow-up (patient app)
  T.appointments.push({ patientId: fatima.id, organizationId: CAS.orgId, hospitalId: CAS.id, departmentId: CAS.depts.get('MG')!.id, practitionerId: staffOf(CAS, 'DOCTOR', 'MG').id, startsAt: moroccoLocalToUtc(addDaysYmd(TODAY, 12), '10:00'), durationMin: 20, reason: 'Contrôle asthme et TSH', status: 'BOOKED', bookedById: staffOf(CAS, 'RECEPTIONIST').id });

  // Laboratory worklist in progress today (Oujda)
  const statuses = ['REQUESTED', 'REQUESTED', 'REQUESTED', 'RECEIVED', 'RECEIVED', 'IN_PROGRESS', 'IN_PROGRESS', 'RESULTED'] as const;
  for (const [k, st] of statuses.entries()) {
    const p = patients.filter((x) => x.hosp === OUJ && x.scenarios[0].labs.length)[k % 12];
    labOrder(p, OUJ, staffOf(OUJ, 'DOCTOR', p.scenarios[0].dept), null, p.scenarios[0], minutes(NOW, -int(30, 300)), st);
  }

  // Bed states beyond occupancy
  const freeBeds = [...hospitals.values()].flatMap((h) => [...h.depts.values()].flatMap((d) => d.beds)).filter((b) => !occupiedBeds.has(b.id));
  for (const b of freeBeds.slice(0, 4)) await prisma.bed.update({ where: { id: b.id }, data: { status: 'CLEANING' } });
  for (const b of freeBeds.slice(4, 6)) await prisma.bed.update({ where: { id: b.id }, data: { status: 'OUT_OF_SERVICE' } });

  // NFC cards for most patients (simulated media; tokens exported for testers)
  const cardsOut: { medicalId: string; name: string; serial: string; ndefPayload: string }[] = [];
  const cards: Prisma.NfcCardCreateManyInput[] = [];
  for (const p of patients.slice(0, 90)) {
    const token = randomToken(32);
    const serial = generateCardSerial();
    const issuer = staffOf(p.hosp, 'RECEPTIONIST');
    if (p === patients[5]) cards.push({ patientId: p.id, serial: generateCardSerial(), tokenHash: hmac(PEPPER, `NFC:${randomToken(32)}`), status: 'LOST', issuedById: issuer.id, issuedAtHospitalId: p.hosp.id, issuedAt: at(200, '10:00'), revokedAt: at(40, '09:00'), revokeReason: 'Déclarée perdue par le patient', simulated: true });
    cards.push({ patientId: p.id, serial, tokenHash: hmac(PEPPER, `NFC:${token}`), status: 'ACTIVE', issuedById: issuer.id, issuedAtHospitalId: p.hosp.id, issuedAt: at(int(10, 150), '10:30'), activatedAt: at(10, '10:30'), simulated: true, lastUsedAt: chance(0.5) ? at(int(0, 9), '11:00') : null });
    cardsOut.push({ medicalId: p.medicalId, name: `${p.firstName} ${p.lastName}`, serial, ndefPayload: `s7n:1:${token}` });
  }
  await prisma.nfcCard.createMany({ data: cards });
  mkdirSync(resolve('storage/demo-credentials'), { recursive: true });
  writeFileSync(resolve('storage/demo-credentials/nfc-cards.json'), JSON.stringify(cardsOut, null, 2));

  // Access history visible to patients + login trail
  for (const p of patients.slice(0, 12)) {
    for (let k = 0; k < 3; k++) {
      const s = staffOf(p.hosp, pick(['DOCTOR', 'NURSE'] as Role[]));
      audit({ occurredAt: at(int(0, 40), hhmm(int(8, 18), int(0, 59))), actor: s, action: pick(['PATIENT_RECORD_ACCESS', 'PATIENT_IDENTIFIED_NFC', 'PATIENT_IDENTIFIED_QR']), patientId: p.id, metadata: { section: 'summary' } });
    }
  }
  for (const s of staff) audit({ occurredAt: at(int(0, 2), hhmm(int(7, 9), int(0, 59))), actor: s, action: 'LOGIN_SUCCESS', metadata: { device: 'registered' } });

  // Patient-facing notifications for the demo accounts
  for (const p of patients.filter((x) => x.userId)) T.notifications.push({ userId: p.userId!, kind: 'APPOINTMENT_REMINDER', title: 'S7ETNA', body: 'Rappel : vous avez un rendez-vous prochainement.', link: '/appointments', createdAt: minutes(NOW, -180) });

  // ── Bulk inserts in FK order ──
  await prisma.careRelationship.createMany({ data: [...T.care.values()], skipDuplicates: true });
  await prisma.allergy.createMany({ data: T.allergies });
  await prisma.condition.createMany({ data: T.conditions });
  await prisma.encounter.createMany({ data: T.encounters });
  await prisma.diagnosis.createMany({ data: T.diagnoses });
  await prisma.clinicalNote.createMany({ data: T.notes });
  await prisma.prescription.createMany({ data: T.prescriptions });
  await prisma.prescriptionItem.createMany({ data: T.items });
  await prisma.medicationScheduledDose.createMany({ data: T.doses });
  await prisma.medicationAdministration.createMany({ data: T.admins });
  await prisma.observation.createMany({ data: T.observations });
  await prisma.laboratoryOrder.createMany({ data: T.labOrders });
  await prisma.laboratoryResult.createMany({ data: T.labResults });
  await prisma.hospitalAdmission.createMany({ data: T.admissions });
  for (const b of T.bedAssign) if (!b.endAt) await prisma.bed.update({ where: { id: b.bedId }, data: { status: 'OCCUPIED', version: { increment: 1 } } });
  await prisma.patientBedAssignment.createMany({ data: T.bedAssign });
  await prisma.dischargeSummary.createMany({ data: T.discharges });
  await prisma.appointment.createMany({ data: T.appointments });
  await prisma.medicalDocument.createMany({ data: T.documents });
  await prisma.notification.createMany({ data: T.notifications });
  await prisma.timelineEvent.createMany({ data: T.timeline });

  // Audit trail — one valid hash chain in chronological order
  audits.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
  let prev = GENESIS;
  const rows: Prisma.AuditLogCreateManyInput[] = [];
  for (const a of audits) {
    const row = { occurredAt: a.occurredAt.toISOString(), actorId: a.actorId, actorRole: a.actorRole, organizationId: a.organizationId, hospitalId: a.hospitalId, action: a.action, outcome: 'SUCCESS', resourceType: a.resourceType ?? null, resourceId: a.resourceId ?? null, patientId: a.patientId ?? null, ip: null, correlationId: null, metadata: JSON.parse(JSON.stringify(a.metadata ?? {})) };
    const hash = sha256(prev + canonical(row));
    rows.push({ ...row, occurredAt: a.occurredAt, metadata: row.metadata as Prisma.InputJsonValue, prevHash: prev, hash });
    prev = hash;
  }
  for (let i = 0; i < rows.length; i += 500) await prisma.auditLog.createMany({ data: rows.slice(i, i + 500) });
  void platform;

  // Fictional website contact requests (example.org addresses only) for the platform admin view.
  await prisma.contactRequest.createMany({
    data: [
      { name: 'Samira Lahlou', email: 'direction@clinique-fictive.example.org', organization: 'Clinique fictive Anfa', role: 'ETABLISSEMENT', message: 'Nous souhaiterions une démonstration pour nos services de médecine et de pédiatrie.', createdAt: new Date(NOW.getTime() - 2 * 86400000) },
      { name: 'Dr Mehdi Ouali', email: 'm.ouali@example.org', organization: null, role: 'PROFESSIONNEL', message: 'Médecin généraliste en cabinet : la version cabinet est-elle prévue ?', createdAt: new Date(NOW.getTime() - 5 * 86400000) },
      { name: 'Hajar Benkirane', email: 'h.benkirane@example.org', organization: 'Éditeur logiciel fictif', role: 'PARTENAIRE_TECHNIQUE', message: "Intéressés par une intégration avec notre logiciel de laboratoire. Documentation de l'API disponible ?", createdAt: new Date(NOW.getTime() - 12 * 86400000), handledAt: new Date(NOW.getTime() - 10 * 86400000) },
    ],
  });

  const counts = {
    établissements: hospitals.size, services: [...hospitals.values()].reduce((a, h) => a + h.depts.size, 0), professionnels: staff.length + 1, patients: patients.length,
    rendezVous: T.appointments.length, consultations: T.encounters.filter((e) => e.type !== 'INPATIENT').length, hospitalisations: T.admissions.length, ordonnances: T.prescriptions.length,
    résultatsLabo: T.labResults.length, administrations: T.admins.length, observationsInfirmières: T.notes.filter((n) => n.kind === 'NURSING').length, constantes: T.observations.length,
    documents: T.documents.length, notifications: T.notifications.length, audit: rows.length, timeline: T.timeline.length,
  };
  console.log('\nS7ETNA — environnement de démonstration (données fictives) chargé.');
  console.table(counts);
  console.log(`Mot de passe de tous les comptes de démonstration : ${DEMO_PASSWORD}`);
}

async function seedKnowledge() {
  const A = (locale: 'fr' | 'en' | 'ar', topic: string, keywords: string[], title: string, body: string) => ({ locale, topic, keywords, title, body, source: 'Fiche d\'éducation thérapeutique S7ETNA (contenu de démonstration, à valider par le comité médical)', approvedBy: 'Comité médical démo' });
  await prisma.knowledgeArticle.createMany({
    data: [
      A('fr', 'hypertension', ['tension', 'hypertension', 'sel', 'sale', 'arterielle'], 'Hypertension et sel', "Réduire le sel aide à contrôler la tension : évitez bouillons cubes, olives et conserves salées, goûtez avant de saler. L'hypertension est souvent silencieuse : le traitement doit être poursuivi même sans symptôme."),
      A('fr', 'antibiotiques', ['antibiotique', 'antibiotiques', 'amoxicilline', 'augmentin'], 'Bien prendre un antibiotique', "Un antibiotique se prend pendant toute la durée prescrite, même si vous vous sentez mieux avant la fin. Ne le partagez pas et ne gardez pas les restes."),
      A('fr', 'diabete', ['diabete', 'glycemie', 'sucre', 'hba1c', 'metformine'], 'Comprendre le diabète de type 2', "L'HbA1c reflète la moyenne de la glycémie sur environ 3 mois. Une alimentation équilibrée, l'activité physique et la prise régulière du traitement permettent de limiter les complications."),
      A('fr', 'glossaire', ['hba1c', 'glyquee'], 'HbA1c (hémoglobine glyquée)', "Examen sanguin qui indique la moyenne de votre glycémie sur les 2 à 3 derniers mois. Votre médecin fixe avec vous l'objectif à atteindre."),
      A('fr', 'glossaire', ['crp', 'inflammation'], 'CRP (protéine C réactive)', "Marqueur sanguin d'inflammation. Elle augmente notamment lors d'infections ; son interprétation dépend du contexte clinique évalué par votre médecin."),
      A('fr', 'glossaire', ['tsh', 'thyroide', 'levothyrox'], 'TSH', "Hormone qui régule la thyroïde. Une TSH élevée peut signaler une thyroïde qui fonctionne au ralenti (hypothyroïdie). Le dosage permet d'ajuster le traitement."),
      A('fr', 'glossaire', ['creatinine', 'rein', 'reins'], 'Créatinine', "Indicateur du fonctionnement des reins, surveillé notamment avec certains traitements de la tension ou du cœur."),
      A('fr', 'glossaire', ['bnp', 'nt-probnp', 'cardiaque'], 'NT-proBNP', "Marqueur sanguin libéré par le cœur lorsqu'il est soumis à une surcharge. Il aide au suivi de l'insuffisance cardiaque."),
      A('fr', 'glossaire', ['hypertension', 'hta'], 'HTA (hypertension artérielle)', "Pression du sang trop élevée dans les artères, au-delà de 140/90 mmHg en consultation. Elle augmente le risque d'AVC et de maladie cardiaque."),
      A('fr', 'glossaire', ['insuffisance', 'cardiaque', 'decompensation'], 'Insuffisance cardiaque', "Le cœur ne pompe pas assez efficacement. Une décompensation correspond à une aggravation (essoufflement, œdèmes) nécessitant souvent une hospitalisation."),
      A('fr', 'glossaire', ['asthme', 'bronchodilatateur', 'ventoline'], 'Bronchodilatateur', "Médicament qui ouvre les bronches et soulage rapidement la gêne respiratoire. Le traitement de fond, lui, prévient les crises."),
      A('fr', 'glossaire', ['ains', 'anti-inflammatoire', 'ibuprofene'], 'AINS (anti-inflammatoires non stéroïdiens)', "Médicaments contre la douleur et l'inflammation (ex. ibuprofène). Ils peuvent être contre-indiqués en cas d'ulcère, d'insuffisance rénale ou d'allergie."),
      A('fr', 'orientation', ['urgence', 'urgences', 'samu', 'appeler'], 'Quand appeler les urgences', "En cas de douleur thoracique, de difficulté à respirer, de malaise, de paralysie ou de saignement abondant, appelez le SAMU (141) ou la Protection civile (15)."),
      A('fr', 'orientation', ['rendez-vous', 'consultation', 'prendre', 'medecin'], 'Prendre rendez-vous', "Depuis l'onglet Rendez-vous, choisissez l'établissement où vous êtes suivi, le praticien et un créneau disponible. Vous pouvez annuler un rendez-vous à l'avance."),
      A('fr', 'documents', ['ordonnance', 'lire', 'comprendre', 'posologie'], 'Lire une ordonnance', "Une ordonnance indique le médicament, la dose (par exemple 1 comprimé de 5 mg), les horaires de prise et la durée. Les consignes particulières (à jeun, pendant le repas) sont à respecter."),
      A('en', 'hypertension', ['blood', 'pressure', 'salt', 'hypertension'], 'High blood pressure and salt', "Reducing salt helps control blood pressure: avoid stock cubes, salty olives and canned food. Keep taking your treatment even without symptoms."),
      A('ar', 'hypertension', ['الضغط', 'الملح'], 'ارتفاع الضغط والملح', 'التقليل من الملح يساعد على التحكم في الضغط: تجنب مكعبات المرق والزيتون والمعلبات المالحة، وواصل العلاج حتى بدون أعراض.'),
      A('ar', 'orientation', ['المستعجلات', 'الإسعاف'], 'متى تتصل بالإسعاف', 'في حالة ألم في الصدر أو ضيق في التنفس أو شلل أو نزيف، اتصل بالإسعاف 141 أو الوقاية المدنية 15.'),
    ],
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
