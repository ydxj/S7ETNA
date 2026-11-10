import { Body, Controller, Get, Injectable, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationKind, Prisma } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { moroccoDayBounds } from '@s7etna/shared-utilities';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx, forbidden, paginate, PageQuery, RequirePermissions, requireTenant } from '../common/common';
import { toIdentity } from '../patients/patients.service';
import { PrismaService } from '../prisma/prisma.service';

const DAY = 86400000;

export class DirectoryQuery extends PageQuery {
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsIn(['ALL', 'ADMITTED', 'OUTPATIENT']) status?: 'ALL' | 'ADMITTED' | 'OUTPATIENT';
  @IsOptional() @IsUUID() departmentId?: string;
  @IsOptional() @IsIn(['MALE', 'FEMALE']) sex?: 'MALE' | 'FEMALE';
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(120) ageMin?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(120) ageMax?: number;
  @IsOptional() @IsString() @MaxLength(60) city?: string;
  @IsOptional() @IsIn(['name', 'recent', 'age']) sort?: 'name' | 'recent' | 'age';
}

class PrefItem {
  @IsIn(['APPOINTMENT_REMINDER', 'APPOINTMENT_CHANGED', 'MEDICATION_REMINDER', 'CARE_TEAM_UPDATE', 'LAB_RESULT_AVAILABLE', 'DISCHARGE', 'ADMINISTRATIVE', 'SECURITY']) kind: NotificationKind;
  @IsBoolean() inApp: boolean;
  @IsBoolean() push: boolean;
}
class PrefsDto {
  @IsArray() @ValidateNested({ each: true }) @Type(() => PrefItem) items: PrefItem[];
}

/**
 * Read models for the professional workspaces and the administrator analytics.
 * Analytics are aggregates only (no clinical detail). Directory and workspaces return
 * minimal identity limited to patients known to the caller's organisation.
 */
@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /* ───────── Patient directory ───────── */

  async directory(ctx: AuthContext, q: DirectoryQuery) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    const { skip, take, page, pageSize } = paginate(q);
    const now = new Date();
    const dob: Prisma.DateTimeFilter = {};
    if (q.ageMax !== undefined) dob.gte = new Date(now.getFullYear() - q.ageMax - 1, now.getMonth(), now.getDate());
    if (q.ageMin !== undefined) dob.lte = new Date(now.getFullYear() - q.ageMin, now.getMonth(), now.getDate());
    const term = q.q?.trim();
    const admittedFilter: Prisma.HospitalAdmissionListRelationFilter = { some: { hospitalId, status: 'ADMITTED', ...(q.departmentId ? { departmentId: q.departmentId } : {}) } };
    const where: Prisma.PatientWhereInput = {
      status: 'ACTIVE',
      careRelations: { some: { organizationId, endedAt: null } },
      ...(term ? { OR: [{ lastName: { contains: term, mode: 'insensitive' } }, { firstName: { contains: term, mode: 'insensitive' } }, { medicalId: { contains: term.toUpperCase().replace(/\s/g, '') } }, { phone: { contains: term.replace(/\D/g, '').slice(-8) || '§' } }] } : {}),
      ...(q.sex ? { sex: q.sex } : {}),
      ...(q.city ? { city: { equals: q.city, mode: 'insensitive' } } : {}),
      ...(Object.keys(dob).length ? { dateOfBirth: dob } : {}),
      ...(q.status === 'ADMITTED' || q.departmentId ? { admissions: admittedFilter } : q.status === 'OUTPATIENT' ? { admissions: { none: { hospitalId, status: 'ADMITTED' } } } : {}),
    };
    const orderBy: Prisma.PatientOrderByWithRelationInput[] = q.sort === 'recent' ? [{ updatedAt: 'desc' }] : q.sort === 'age' ? [{ dateOfBirth: 'asc' }] : [{ lastName: 'asc' }, { firstName: 'asc' }];
    const [rows, total, cities] = await Promise.all([
      this.prisma.patient.findMany({
        where, orderBy, skip, take,
        include: {
          admissions: { where: { hospitalId, status: 'ADMITTED' }, include: { department: { select: { name: true } }, beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } } } },
          encounters: { where: { organizationId }, orderBy: { startedAt: 'desc' }, take: 1, select: { startedAt: true } },
          appointments: { where: { organizationId, startsAt: { gte: now }, status: 'BOOKED' }, orderBy: { startsAt: 'asc' }, take: 1, select: { startsAt: true } },
          nfcCards: { where: { status: 'ACTIVE' }, select: { id: true }, take: 1 },
        },
      }),
      this.prisma.patient.count({ where }),
      this.prisma.patient.findMany({ where: { careRelations: { some: { organizationId } } }, distinct: ['city'], select: { city: true } }),
    ]);
    const clinical = ctx.permissions.includes(PERMISSIONS.PATIENT_READ_CLINICAL);
    const alertCounts = clinical && rows.length
      ? await this.prisma.allergy.groupBy({ by: ['patientId'], where: { patientId: { in: rows.map((r) => r.id) }, status: 'ACTIVE', severity: { in: ['HIGH', 'CRITICAL'] } }, _count: true })
      : [];
    const am = new Map(alertCounts.map((a) => [a.patientId, a._count]));
    await this.audit.log(ctx, { action: 'PATIENT_DIRECTORY_VIEWED', metadata: { page, results: rows.length } });
    return {
      items: rows.map((p) => {
        const a = p.admissions[0];
        return {
          ...toIdentity(p),
          phone: p.phone,
          insuranceProvider: p.insuranceProvider,
          lastVisit: p.encounters[0]?.startedAt ?? null,
          nextAppointment: p.appointments[0]?.startsAt ?? null,
          hasActiveCard: p.nfcCards.length > 0,
          admission: a ? { id: a.id, department: a.department.name, bed: a.beds[0] ? a.beds[0].bed.room.number + '-' + a.beds[0].bed.label : null, since: a.admittedAt } : null,
          highAlerts: clinical ? am.get(p.id) ?? 0 : null,
        };
      }),
      total, page, pageSize,
      facets: { cities: cities.map((c) => c.city).filter(Boolean).sort() as string[] },
    };
  }

  /* ───────── Administrator analytics ───────── */

  async overview(ctx: AuthContext) {
    if (ctx.role === 'PLATFORM_ADMIN') return this.platformOverview();
    const { organizationId, hospitalId } = requireTenant(ctx);
    const { start: todayStart, end: todayEnd } = moroccoDayBounds();
    const d30 = new Date(Date.now() - 30 * DAY);
    const d7 = new Date(Date.now() - 7 * DAY);
    const [
      patients, professionals, consult30, apptToday, admitted, discharged30, departments, consultPerDay, admissionsPerWeek, deptConsults, deptAdmitted,
      medAdmin7, outOfService, overdueDoses, staleLabs, emergencyPending, recentAdmin, labTat,
    ] = await Promise.all([
      this.prisma.careRelationship.count({ where: { organizationId, endedAt: null } }),
      this.prisma.hospitalStaff.groupBy({ by: ['role'], where: { hospitalId, active: true }, _count: true }),
      this.prisma.encounter.count({ where: { hospitalId, type: { not: 'INPATIENT' }, startedAt: { gte: d30 } } }),
      this.prisma.appointment.groupBy({ by: ['status'], where: { hospitalId, startsAt: { gte: todayStart, lt: todayEnd } }, _count: true }),
      this.prisma.hospitalAdmission.count({ where: { hospitalId, status: 'ADMITTED' } }),
      this.prisma.hospitalAdmission.count({ where: { hospitalId, status: 'DISCHARGED', dischargedAt: { gte: d30 } } }),
      this.prisma.department.findMany({ where: { hospitalId }, include: { rooms: { include: { beds: { select: { status: true } } } } }, orderBy: { name: 'asc' } }),
      this.prisma.$queryRaw<{ day: string; n: bigint }[]>`SELECT to_char(date_trunc('day', "startedAt" AT TIME ZONE 'Africa/Casablanca'), 'YYYY-MM-DD') AS day, count(*)::bigint AS n FROM encounters WHERE "hospitalId" = ${hospitalId}::uuid AND type <> 'INPATIENT' AND "startedAt" >= ${d30} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw<{ week: string; admitted: bigint; discharged: bigint }[]>`SELECT to_char(w, 'YYYY-MM-DD') AS week,
          (SELECT count(*) FROM hospital_admissions a WHERE a."hospitalId" = ${hospitalId}::uuid AND a."admittedAt" >= w AND a."admittedAt" < w + interval '7 day')::bigint AS admitted,
          (SELECT count(*) FROM hospital_admissions a WHERE a."hospitalId" = ${hospitalId}::uuid AND a."dischargedAt" >= w AND a."dischargedAt" < w + interval '7 day')::bigint AS discharged
        FROM generate_series(date_trunc('week', now()) - interval '11 week', date_trunc('week', now()), interval '1 week') AS w`,
      this.prisma.encounter.groupBy({ by: ['departmentId'], where: { hospitalId, startedAt: { gte: d30 } }, _count: true }),
      this.prisma.hospitalAdmission.groupBy({ by: ['departmentId'], where: { hospitalId, status: 'ADMITTED' }, _count: true }),
      this.prisma.medicationAdministration.groupBy({ by: ['status'], where: { hospitalId, occurredAt: { gte: d7 } }, _count: true }),
      this.prisma.bed.count({ where: { room: { hospitalId }, status: 'OUT_OF_SERVICE' } }),
      this.prisma.medicationScheduledDose.count({ where: { hospitalId, status: 'SCHEDULED', scheduledAt: { lt: new Date(Date.now() - 60 * 60000), gte: new Date(Date.now() - DAY) }, patient: { admissions: { some: { hospitalId, status: 'ADMITTED' } } } } }),
      this.prisma.laboratoryOrder.count({ where: { hospitalId, status: { in: ['REQUESTED', 'RECEIVED'] }, requestedAt: { lt: new Date(Date.now() - 4 * 3600000) } } }),
      this.prisma.emergencyAccessSession.count({ where: { organizationId, reviewedAt: null } }),
      this.prisma.auditLog.findMany({
        where: { hospitalId, action: { in: ['PATIENT_REGISTERED', 'PATIENT_ADMITTED', 'PATIENT_DISCHARGED', 'STAFF_MEMBER_ADDED', 'PERMISSIONS_CHANGED', 'NFC_CARD_ISSUED', 'NFC_CARD_REVOKED', 'EMERGENCY_ACCESS_GRANTED', 'DEPARTMENT_CREATED', 'BED_STATUS_CHANGED'] } },
        orderBy: { id: 'desc' }, take: 12,
      }),
      this.prisma.$queryRaw<{ hours: number | null }[]>`SELECT avg(extract(epoch FROM ("validatedAt" - "requestedAt")) / 3600)::float AS hours FROM laboratory_orders WHERE "hospitalId" = ${hospitalId}::uuid AND "validatedAt" >= ${d30}`,
    ]);
    const actorIds = [...new Set(recentAdmin.map((a) => a.actorId).filter(Boolean))] as string[];
    const actors = await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, displayName: true } });
    const an = new Map(actors.map((a) => [a.id, a.displayName]));
    const dc = new Map(deptConsults.map((d) => [d.departmentId, d._count]));
    const da = new Map(deptAdmitted.map((d) => [d.departmentId, d._count]));
    // Fill missing days with zero so the chart shows a true 30-day series.
    const series: { day: string; count: number }[] = [];
    const perDay = new Map(consultPerDay.map((r) => [r.day, Number(r.n)]));
    for (let i = 29; i >= 0; i--) {
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Casablanca' }).format(new Date(Date.now() - i * DAY));
      series.push({ day, count: perDay.get(day) ?? 0 });
    }
    const totalBeds = departments.flatMap((d) => d.rooms.flatMap((r) => r.beds));
    const ma = Object.fromEntries(medAdmin7.map((m) => [m.status, m._count]));
    const alerts = [
      overdueDoses && { level: 'HIGH', code: 'OVERDUE_DOSES', count: overdueDoses },
      staleLabs && { level: 'MODERATE', code: 'STALE_LAB_ORDERS', count: staleLabs },
      emergencyPending && { level: 'HIGH', code: 'EMERGENCY_REVIEW', count: emergencyPending },
      outOfService && { level: 'LOW', code: 'BEDS_OUT_OF_SERVICE', count: outOfService },
    ].filter(Boolean);
    return {
      scope: { organizationId, hospitalId },
      totals: {
        patients, professionals: professionals.reduce((a, p) => a + p._count, 0), consultations30d: consult30, appointmentsToday: apptToday.reduce((a, s) => a + s._count, 0),
        admitted, discharged30d: discharged30, beds: totalBeds.length, occupied: totalBeds.filter((b) => b.status === 'OCCUPIED').length,
        labTurnaroundHours: labTat[0]?.hours ? Math.round(labTat[0].hours * 10) / 10 : null,
      },
      professionalsByRole: Object.fromEntries(professionals.map((p) => [p.role, p._count])),
      appointmentsTodayByStatus: Object.fromEntries(apptToday.map((a) => [a.status, a._count])),
      consultationsPerDay: series,
      admissionsPerWeek: admissionsPerWeek.map((w) => ({ week: w.week, admitted: Number(w.admitted), discharged: Number(w.discharged) })),
      departments: departments.map((d) => {
        const beds = d.rooms.flatMap((r) => r.beds);
        return { id: d.id, name: d.name, code: d.code, consultations30d: dc.get(d.id) ?? 0, inpatients: da.get(d.id) ?? 0, beds: beds.length, occupied: beds.filter((b) => b.status === 'OCCUPIED').length, cleaning: beds.filter((b) => b.status === 'CLEANING').length };
      }),
      medicationAdministration7d: { administered: ma.ADMINISTERED ?? 0, delayed: ma.DELAYED ?? 0, refused: ma.REFUSED ?? 0, missed: ma.MISSED ?? 0, held: ma.HELD ?? 0, notAdministered: ma.NOT_ADMINISTERED ?? 0 },
      alerts,
      recentActivity: recentAdmin.map((a) => ({ id: a.id.toString(), at: a.occurredAt, action: a.action, actor: a.actorId ? an.get(a.actorId) ?? '—' : '—', role: a.actorRole })),
    };
  }

  private async platformOverview() {
    const orgs = await this.prisma.organization.findMany({ include: { hospitals: { select: { id: true, name: true, city: true } } } });
    const rows = await Promise.all(orgs.map(async (o) => ({
      id: o.id, name: o.name, city: o.city, status: o.status, type: o.type, hospitals: o.hospitals.length,
      patients: await this.prisma.careRelationship.count({ where: { organizationId: o.id } }),
      staff: await this.prisma.hospitalStaff.count({ where: { hospital: { organizationId: o.id }, active: true } }),
      consultations30d: await this.prisma.encounter.count({ where: { organizationId: o.id, startedAt: { gte: new Date(Date.now() - 30 * DAY) } } }),
    })));
    return { platform: true, organizations: rows, totals: { patients: await this.prisma.patient.count({ where: { status: 'ACTIVE' } }), users: await this.prisma.user.count({ where: { status: 'ACTIVE' } }), auditEvents: await this.prisma.auditLog.count() } };
  }

  /** Operational report per department over a period (aggregates only). */
  async report(ctx: AuthContext, days: number) {
    const { hospitalId } = requireTenant(ctx);
    const from = new Date(Date.now() - days * DAY);
    const deps = await this.prisma.department.findMany({ where: { hospitalId }, orderBy: { name: 'asc' } });
    const rows = await Promise.all(deps.map(async (d) => {
      const [consultations, admissions, discharges, los, noShow, appts] = await Promise.all([
        this.prisma.encounter.count({ where: { departmentId: d.id, type: { not: 'INPATIENT' }, startedAt: { gte: from } } }),
        this.prisma.hospitalAdmission.count({ where: { departmentId: d.id, admittedAt: { gte: from } } }),
        this.prisma.hospitalAdmission.count({ where: { departmentId: d.id, dischargedAt: { gte: from } } }),
        this.prisma.$queryRaw<{ days: number | null }[]>`SELECT avg(extract(epoch FROM ("dischargedAt" - "admittedAt")) / 86400)::float AS days FROM hospital_admissions WHERE "departmentId" = ${d.id}::uuid AND "dischargedAt" >= ${from}`,
        this.prisma.appointment.count({ where: { departmentId: d.id, startsAt: { gte: from, lte: new Date() }, status: 'NO_SHOW' } }),
        this.prisma.appointment.count({ where: { departmentId: d.id, startsAt: { gte: from, lte: new Date() } } }),
      ]);
      return { department: d.name, code: d.code, consultations, admissions, discharges, averageLengthOfStayDays: los[0]?.days ? Math.round(los[0].days * 10) / 10 : null, noShowRate: appts ? Math.round((noShow / appts) * 1000) / 10 : null, appointments: appts };
    }));
    await this.audit.log(ctx, { action: 'OPERATIONAL_REPORT_VIEWED', metadata: { days } });
    return { from, to: new Date(), days, rows };
  }

  /* ───────── Doctor workspace ───────── */

  async doctorWorkspace(ctx: AuthContext) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    if (ctx.role !== 'DOCTOR') throw forbidden('DOCTOR_ONLY');
    const { start, end } = moroccoDayBounds();
    const [inpatients, schedule, toValidate, recent, inProgress] = await Promise.all([
      this.prisma.hospitalAdmission.findMany({
        where: { hospitalId, status: 'ADMITTED', attendingId: ctx.userId },
        include: { patient: true, department: true, beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } } },
        orderBy: { admittedAt: 'asc' },
      }),
      this.prisma.appointment.findMany({ where: { practitionerId: ctx.userId, startsAt: { gte: start, lt: end } }, include: { patient: true }, orderBy: { startsAt: 'asc' } }),
      this.prisma.laboratoryOrder.findMany({ where: { organizationId, status: 'RESULTED' }, include: { patient: true, results: true }, orderBy: { resultedAt: 'asc' }, take: 20 }),
      this.prisma.encounter.findMany({ where: { practitionerId: ctx.userId, type: { not: 'INPATIENT' } }, include: { patient: true, diagnoses: { take: 1 } }, orderBy: { startedAt: 'desc' }, take: 8 }),
      this.prisma.encounter.findMany({ where: { practitionerId: ctx.userId, status: 'IN_PROGRESS', type: { not: 'INPATIENT' } }, include: { patient: true }, take: 5 }),
    ]);
    const ids = inpatients.map((a) => a.patientId);
    const [allergies, vitals] = await Promise.all([
      this.prisma.allergy.findMany({ where: { patientId: { in: ids }, status: 'ACTIVE' }, select: { patientId: true, substance: true, severity: true } }),
      this.prisma.observation.findMany({ where: { patientId: { in: ids }, category: 'VITAL_SIGN', effectiveAt: { gte: new Date(Date.now() - DAY) } }, orderBy: { effectiveAt: 'desc' } }),
    ]);
    await this.audit.log(ctx, { action: 'DOCTOR_WORKSPACE_VIEWED', metadata: { inpatients: ids.length } });
    return {
      inpatients: inpatients.map((a) => {
        const v = vitals.filter((o) => o.patientId === a.patientId);
        const latest: Record<string, { value: number; interpretation: string | null; at: Date }> = {};
        for (const o of v) if (!latest[o.code]) latest[o.code] = { value: Number(o.valueNumeric), interpretation: o.interpretation, at: o.effectiveAt };
        return {
          admissionId: a.id, patient: toIdentity(a.patient), department: a.department.name, bed: a.beds[0] ? `${a.beds[0].bed.room.number}-${a.beds[0].bed.label}` : null,
          reason: a.reason, admittedAt: a.admittedAt, dayOfStay: Math.max(1, Math.ceil((Date.now() - a.admittedAt.getTime()) / DAY)),
          allergies: allergies.filter((x) => x.patientId === a.patientId).map((x) => ({ substance: x.substance, severity: x.severity })),
          latestVitals: latest, abnormalVitals: Object.entries(latest).filter(([, x]) => x.interpretation === 'ABNORMAL').map(([k]) => k),
        };
      }),
      schedule: schedule.map((s) => ({ id: s.id, startsAt: s.startsAt, durationMin: s.durationMin, reason: s.reason, status: s.status, patient: toIdentity(s.patient) })),
      resultsToValidate: toValidate.map((o) => ({ id: o.id, patient: toIdentity(o.patient), resultedAt: o.resultedAt, priority: o.priority, abnormal: o.results.filter((r) => r.flag !== 'NORMAL').length, tests: o.results.map((r) => r.testName) })),
      recentConsultations: recent.map((e) => ({ id: e.id, startedAt: e.startedAt, status: e.status, chiefComplaint: e.chiefComplaint, diagnosis: e.diagnoses[0]?.description ?? null, patient: toIdentity(e.patient) })),
      openConsultations: inProgress.map((e) => ({ id: e.id, startedAt: e.startedAt, chiefComplaint: e.chiefComplaint, patient: toIdentity(e.patient) })),
    };
  }

  async myConsultations(ctx: AuthContext, q: PageQuery) {
    const { skip, take, page, pageSize } = paginate(q);
    const where: Prisma.EncounterWhereInput = { practitionerId: ctx.userId, type: { not: 'INPATIENT' } };
    const [rows, total] = await Promise.all([
      this.prisma.encounter.findMany({ where, include: { patient: true, diagnoses: { take: 1, orderBy: { recordedAt: 'asc' } } }, orderBy: { startedAt: 'desc' }, skip, take }),
      this.prisma.encounter.count({ where }),
    ]);
    return { items: rows.map((e) => ({ id: e.id, startedAt: e.startedAt, status: e.status, type: e.type, chiefComplaint: e.chiefComplaint, diagnosis: e.diagnoses[0] ? `${e.diagnoses[0].code ? e.diagnoses[0].code + ' — ' : ''}${e.diagnoses[0].description}` : null, patient: toIdentity(e.patient) })), total, page, pageSize };
  }

  /* ───────── Nursing workspace: care tasks derived from live data ───────── */

  async nursingWorkspace(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    const admissions = await this.prisma.hospitalAdmission.findMany({
      where: { hospitalId, status: 'ADMITTED', ...(ctx.departmentId ? { departmentId: ctx.departmentId } : {}) },
      include: { patient: true, department: true, beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } } },
      orderBy: { admittedAt: 'asc' },
    });
    const ids = admissions.map((a) => a.patientId);
    const now = Date.now();
    const [doses, lastVitals, labs, notes, allergies] = await Promise.all([
      this.prisma.medicationScheduledDose.findMany({
        where: { patientId: { in: ids }, hospitalId, status: 'SCHEDULED', scheduledAt: { gte: new Date(now - 12 * 3600000), lte: new Date(now + 4 * 3600000) } },
        include: { prescriptionItem: { include: { medication: true } } }, orderBy: { scheduledAt: 'asc' },
      }),
      this.prisma.observation.groupBy({ by: ['patientId'], where: { patientId: { in: ids }, category: 'VITAL_SIGN' }, _max: { effectiveAt: true } }),
      this.prisma.laboratoryOrder.findMany({ where: { patientId: { in: ids }, hospitalId, status: 'REQUESTED' }, orderBy: { requestedAt: 'asc' } }),
      this.prisma.clinicalNote.groupBy({ by: ['patientId'], where: { patientId: { in: ids }, kind: 'NURSING' }, _max: { recordedAt: true } }),
      this.prisma.allergy.findMany({ where: { patientId: { in: ids }, status: 'ACTIVE' }, select: { patientId: true, substance: true, severity: true } }),
    ]);
    const lv = new Map(lastVitals.map((v) => [v.patientId, v._max.effectiveAt]));
    const ln = new Map(notes.map((n) => [n.patientId, n._max.recordedAt]));
    const tasks: { id: string; type: 'DOSE' | 'VITALS' | 'LAB_SAMPLE' | 'NURSING_NOTE'; priority: 'HIGH' | 'MODERATE' | 'LOW'; dueAt: Date; patientId: string; label: string; detail?: string }[] = [];
    for (const d of doses) {
      const late = now - d.scheduledAt.getTime();
      tasks.push({ id: `dose:${d.id}`, type: 'DOSE', priority: late > 3600000 ? 'HIGH' : late > -3600000 ? 'MODERATE' : 'LOW', dueAt: d.scheduledAt, patientId: d.patientId, label: `${d.prescriptionItem.medication.name} ${d.prescriptionItem.medication.strength}`, detail: `${d.prescriptionItem.doseAmount.toString()} ${d.prescriptionItem.doseUnit} · ${d.prescriptionItem.route}` });
    }
    for (const a of admissions) {
      const last = lv.get(a.patientId);
      const due = last ? new Date(last.getTime() + 8 * 3600000) : a.admittedAt;
      if (due.getTime() < now + 2 * 3600000) tasks.push({ id: `vitals:${a.patientId}`, type: 'VITALS', priority: due.getTime() < now - 2 * 3600000 ? 'HIGH' : 'MODERATE', dueAt: due, patientId: a.patientId, label: 'Relevé des constantes', detail: last ? `Dernier relevé il y a ${Math.round((now - last.getTime()) / 3600000)} h` : 'Aucun relevé depuis l\'admission' });
      const note = ln.get(a.patientId);
      if (!note || now - note.getTime() > 12 * 3600000) tasks.push({ id: `note:${a.patientId}`, type: 'NURSING_NOTE', priority: 'LOW', dueAt: new Date(now), patientId: a.patientId, label: 'Transmission infirmière', detail: note ? 'Dernière transmission > 12 h' : 'Aucune transmission' });
    }
    for (const l of labs) tasks.push({ id: `lab:${l.id}`, type: 'LAB_SAMPLE', priority: l.priority === 'URGENT' ? 'HIGH' : 'MODERATE', dueAt: l.requestedAt, patientId: l.patientId, label: 'Prélèvement biologique', detail: l.testCodes.join(', ') });
    const rank = { HIGH: 0, MODERATE: 1, LOW: 2 };
    tasks.sort((a, b) => rank[a.priority] - rank[b.priority] || a.dueAt.getTime() - b.dueAt.getTime());
    await this.audit.log(ctx, { action: 'NURSING_WORKSPACE_VIEWED', metadata: { patients: ids.length, tasks: tasks.length } });
    return {
      patients: admissions.map((a) => ({
        admissionId: a.id, patient: toIdentity(a.patient), department: a.department.name, bed: a.beds[0] ? `${a.beds[0].bed.room.number}-${a.beds[0].bed.label}` : null, reason: a.reason, admittedAt: a.admittedAt,
        allergies: allergies.filter((x) => x.patientId === a.patientId).map((x) => ({ substance: x.substance, severity: x.severity })),
        pendingDoses: doses.filter((d) => d.patientId === a.patientId).length, lastVitalsAt: lv.get(a.patientId) ?? null,
      })),
      tasks,
    };
  }

  /* ───────── Notification preferences ───────── */

  async preferences(ctx: AuthContext) {
    const rows = await this.prisma.notificationPreference.findMany({ where: { userId: ctx.userId } });
    const kinds: NotificationKind[] = ['APPOINTMENT_REMINDER', 'APPOINTMENT_CHANGED', 'MEDICATION_REMINDER', 'CARE_TEAM_UPDATE', 'LAB_RESULT_AVAILABLE', 'DISCHARGE', 'ADMINISTRATIVE', 'SECURITY'];
    return kinds.map((kind) => rows.find((r) => r.kind === kind) ?? { userId: ctx.userId, kind, inApp: true, push: true });
  }

  async setPreferences(ctx: AuthContext, dto: PrefsDto) {
    for (const p of dto.items) {
      // Security notifications cannot be switched off.
      const inApp = p.kind === 'SECURITY' ? true : p.inApp;
      await this.prisma.notificationPreference.upsert({ where: { userId_kind: { userId: ctx.userId, kind: p.kind } }, create: { userId: ctx.userId, kind: p.kind, inApp, push: p.push }, update: { inApp, push: p.push } });
    }
    await this.audit.log(ctx, { action: 'NOTIFICATION_PREFERENCES_CHANGED' });
    return this.preferences(ctx);
  }
}

@ApiTags('analytics')
@ApiBearerAuth()
@Controller()
export class AnalyticsController {
  constructor(private readonly svc: AnalyticsService) {}

  @Get('patients-directory') @RequirePermissions(PERMISSIONS.PATIENT_READ_ADMIN)
  directory(@Ctx() c: AuthContext, @Query() q: DirectoryQuery) { return this.svc.directory(c, q); }

  @Get('analytics/overview')
  overview(@Ctx() c: AuthContext) {
    if (!c.permissions.includes(PERMISSIONS.HOSPITAL_DASHBOARD) && !c.permissions.includes(PERMISSIONS.AUDIT_READ)) throw forbidden('PERMISSION_DENIED');
    return this.svc.overview(c);
  }

  @Get('analytics/report') @RequirePermissions(PERMISSIONS.HOSPITAL_DASHBOARD)
  report(@Ctx() c: AuthContext, @Query('days') days?: string) {
    const d = Number(days);
    return this.svc.report(c, Number.isFinite(d) && d >= 1 && d <= 365 ? Math.round(d) : 30);
  }

  @Get('workspace/doctor') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  doctor(@Ctx() c: AuthContext) { return this.svc.doctorWorkspace(c); }

  @Get('workspace/consultations') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  myConsultations(@Ctx() c: AuthContext, @Query() q: PageQuery) { return this.svc.myConsultations(c, q); }

  @Get('workspace/nursing') @RequirePermissions(PERMISSIONS.MEDADMIN_RECORD)
  nursing(@Ctx() c: AuthContext) { return this.svc.nursingWorkspace(c); }

  @Get('notifications/preferences')
  prefs(@Ctx() c: AuthContext) { return this.svc.preferences(c); }

  @Put('notifications/preferences')
  setPrefs(@Ctx() c: AuthContext, @Body() dto: PrefsDto) { return this.svc.setPreferences(c, dto); }
}
