import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Allergy, MedicationCatalog, MedRoute, Prisma } from '@prisma/client';
import type { MedicationDose } from '@s7etna/shared-types';
import { ADMINISTRATION_STATUSES, PERMISSIONS, ROUTES } from '@s7etna/shared-types';
import { addDaysYmd, moroccoLocalToUtc, moroccoYmd } from '@s7etna/shared-utilities';
import { checkVital, VITAL_SIGNS, type VitalSignCode } from '@s7etna/validation';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length,
  Matches, Max, MaxLength, Min, ValidateNested,
} from 'class-validator';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { NotificationsService } from '../notifications/notifications';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

/* ───────────────────────── DTOs ───────────────────────── */

class PrescriptionItemDto {
  @ApiProperty() @IsUUID() medicationId: string;
  @ApiProperty() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(100000) doseAmount: number;
  @ApiProperty() @IsString() @Length(1, 20) doseUnit: string;
  @ApiProperty({ enum: ROUTES }) @IsIn(ROUTES) route: MedRoute;
  @ApiProperty({ example: ['08:00', '20:00'] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(12) @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { each: true }) timesOfDay: string[];
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(365) durationDays: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(500) instructions?: string;
}
export class CreatePrescriptionDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() encounterId?: string;
  @ApiProperty({ type: [PrescriptionItemDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(15) @ValidateNested({ each: true }) @Type(() => PrescriptionItemDto) items: PrescriptionItemDto[];
  @ApiPropertyOptional({ description: 'Warning codes the prescriber explicitly acknowledged' }) @IsOptional() @IsArray() @IsString({ each: true }) acknowledgedWarnings?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}
export class CheckPrescriptionDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @IsArray() @IsUUID('4', { each: true }) medicationIds: string[];
}
class Checks {
  @IsBoolean() patient: boolean;
  @IsBoolean() medication: boolean;
  @IsBoolean() dose: boolean;
  @IsBoolean() route: boolean;
  @IsBoolean() time: boolean;
}
export class RecordAdministrationDto {
  @ApiProperty() @IsUUID() doseId: string;
  @ApiProperty({ description: 'Dose version read by the client (optimistic concurrency)' }) @Type(() => Number) @IsInt() doseVersion: number;
  @ApiProperty({ enum: ADMINISTRATION_STATUSES }) @IsIn(ADMINISTRATION_STATUSES) status: (typeof ADMINISTRATION_STATUSES)[number];
  @ApiProperty() @IsDateString() occurredAt: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsNumber() doseGiven?: number;
  @ApiPropertyOptional({ enum: ROUTES }) @IsOptional() @IsIn(ROUTES) routeGiven?: MedRoute;
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(500) reason?: string;
  @ApiProperty({ type: Checks }) @IsObject() @ValidateNested() @Type(() => Checks) checks: Checks;
  @ApiPropertyOptional() @IsOptional() @IsArray() @IsString({ each: true }) acknowledgedWarnings?: string[];
  @ApiPropertyOptional({ enum: ['NFC', 'QR', 'MEDICAL_ID', 'NONE'] }) @IsOptional() @IsIn(['NFC', 'QR', 'MEDICAL_ID', 'NONE']) identificationMethod?: string;
  /** Explicit final confirmation — never inferred from opening the screen. */
  @ApiProperty() @IsBoolean() confirm: boolean;
}
class VitalDto {
  @IsIn(['HEART_RATE', 'SYSTOLIC_BP', 'DIASTOLIC_BP', 'TEMPERATURE', 'RESPIRATORY_RATE', 'SPO2', 'GLUCOSE', 'WEIGHT', 'PAIN_SCORE']) code: VitalSignCode;
  @Type(() => Number) @IsNumber() value: number;
}
export class RecordVitalsDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty({ type: [VitalDto] }) @IsArray() @ArrayMinSize(1) @ArrayMaxSize(9) @ValidateNested({ each: true }) @Type(() => VitalDto) vitals: VitalDto[];
  @ApiPropertyOptional() @IsOptional() @IsDateString() effectiveAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

/* ───────────────────────── Helpers ───────────────────────── */

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();

export function allergyConflicts<A extends Pick<Allergy, 'id' | 'substanceKey' | 'substance' | 'severity'>>(med: Pick<MedicationCatalog, 'allergyKeys' | 'activeIngredient' | 'name'>, allergies: A[]): A[] {
  const keys = [...med.allergyKeys.split(','), med.activeIngredient, med.name].map(norm).filter(Boolean);
  return allergies.filter((a) => {
    const s = norm(a.substanceKey);
    return keys.some((k) => k === s || k.includes(s) || s.includes(k));
  });
}

function frequencyLabel(times: string[]) {
  return `${times.length}×/j — ${times.join(', ')}`;
}

/* ───────────────────────── Service ───────────────────────── */

@Injectable()
export class MedicationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly notifications: NotificationsService,
  ) {}

  searchCatalog(q: string) {
    const term = (q ?? '').trim();
    return this.prisma.medicationCatalog.findMany({
      where: term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { activeIngredient: { contains: term, mode: 'insensitive' } }] } : {},
      orderBy: { name: 'asc' },
      take: 25,
    });
  }

  /** Decision support only: returns warnings, never blocks a clinician's documented decision. */
  async check(ctx: AuthContext, patientId: string, medicationIds: string[]) {
    await this.policy.assert(ctx, patientId, 'CLINICAL');
    const [meds, allergies, activeItems] = await Promise.all([
      this.prisma.medicationCatalog.findMany({ where: { id: { in: medicationIds } } }),
      this.prisma.allergy.findMany({ where: { patientId, status: 'ACTIVE' } }),
      this.prisma.prescriptionItem.findMany({
        where: { status: 'ACTIVE', endDate: { gte: new Date() }, prescription: { patientId, status: 'ACTIVE' } },
        include: { medication: true },
      }),
    ]);
    const warnings: { code: string; kind: 'ALLERGY' | 'DUPLICATE_THERAPY'; severity: string; medicationId: string; message: string; verification?: string }[] = [];
    for (const m of meds) {
      for (const a of allergyConflicts(m, allergies)) {
        warnings.push({ code: `ALLERGY:${a.id}:${m.id}`, kind: 'ALLERGY', severity: a.severity, medicationId: m.id, verification: a.verification, message: `${m.name}: documented allergy to ${a.substance}${a.reaction ? ` (${a.reaction})` : ''}` });
      }
      for (const i of activeItems.filter((x) => norm(x.medication.activeIngredient) === norm(m.activeIngredient))) {
        warnings.push({ code: `DUPLICATE_THERAPY:${i.id}:${m.id}`, kind: 'DUPLICATE_THERAPY', severity: 'MODERATE', medicationId: m.id, message: `${m.activeIngredient} is already prescribed (${i.medication.name})` });
      }
    }
    return { warnings };
  }

  async createPrescription(ctx: AuthContext, dto: CreatePrescriptionDto) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    const { warnings } = await this.check(ctx, dto.patientId, dto.items.map((i) => i.medicationId));
    const ack = new Set(dto.acknowledgedWarnings ?? []);
    const pending = warnings.filter((w) => !ack.has(w.code));
    if (pending.length) throw conflict('PRESCRIPTION_WARNINGS', 'Review and acknowledge the clinical warnings before signing', { warnings: pending });

    const meds = await this.prisma.medicationCatalog.findMany({ where: { id: { in: dto.items.map((i) => i.medicationId) } } });
    if (meds.length !== new Set(dto.items.map((i) => i.medicationId)).size) throw badRequest('UNKNOWN_MEDICATION', 'Unknown medication');
    if (dto.encounterId) {
      const enc = await this.prisma.encounter.findUnique({ where: { id: dto.encounterId } });
      if (!enc || enc.patientId !== dto.patientId || enc.organizationId !== organizationId) throw badRequest('ENCOUNTER_MISMATCH', 'Invalid encounter');
    }

    const now = new Date();
    const rx = await this.prisma.$transaction(async (tx) => {
      const p = await tx.prescription.create({ data: { patientId: dto.patientId, encounterId: dto.encounterId, organizationId, hospitalId, prescriberId: ctx.userId, notes: dto.notes } });
      for (const item of dto.items) {
        const startYmd = item.startDate ? item.startDate.slice(0, 10) : moroccoYmd(now);
        const times = [...new Set(item.timesOfDay)].sort();
        const startDate = moroccoLocalToUtc(startYmd, '00:00');
        const endDate = moroccoLocalToUtc(addDaysYmd(startYmd, item.durationDays), '00:00');
        const created = await tx.prescriptionItem.create({
          data: {
            prescriptionId: p.id, medicationId: item.medicationId, doseAmount: new Prisma.Decimal(item.doseAmount), doseUnit: item.doseUnit,
            route: item.route, timesOfDay: times, durationDays: item.durationDays, startDate, endDate, instructions: item.instructions,
          },
        });
        const doses: Prisma.MedicationScheduledDoseCreateManyInput[] = [];
        for (let d = 0; d < item.durationDays; d++) {
          const ymd = addDaysYmd(startYmd, d);
          for (const t of times) {
            const at = moroccoLocalToUtc(ymd, t);
            if (at.getTime() >= now.getTime() - 30 * 60000) doses.push({ prescriptionItemId: created.id, patientId: dto.patientId, hospitalId, scheduledAt: at });
          }
        }
        if (doses.length) await tx.medicationScheduledDose.createMany({ data: doses });
      }
      const names = dto.items.map((i) => meds.find((m) => m.id === i.medicationId)!.name);
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: 'PRESCRIPTION_ISSUED', resourceType: 'Prescription', resourceId: p.id,
        summary: `Prescription: ${names.join(', ')}`, details: { items: dto.items.length, acknowledgedWarnings: [...ack].length },
      });
      await this.audit.log(ctx, { action: 'PRESCRIPTION_CREATED', resourceType: 'Prescription', resourceId: p.id, patientId: dto.patientId, metadata: { items: dto.items.length, acknowledgedWarnings: [...ack] } }, tx);
      const patientUser = await this.notifications.patientUserId(dto.patientId, tx);
      if (patientUser) await this.notifications.create({ userId: patientUser, kind: 'CARE_TEAM_UPDATE', title: 'S7ETNA', body: 'Une nouvelle ordonnance a été ajoutée à votre dossier.', link: '/record', patientId: dto.patientId }, tx);
      return p;
    });
    this.timeline.notifyChanged(dto.patientId, 'PRESCRIPTION_ISSUED');
    return this.prisma.prescription.findUnique({ where: { id: rx.id }, include: { items: { include: { medication: true } } } });
  }

  async listPrescriptions(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const rows = await this.prisma.prescription.findMany({
      where: { patientId, ...this.policy.orgFilter(access) },
      include: { items: { include: { medication: true } } },
      orderBy: { signedAt: 'desc' },
      take: 50,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.prescriberId) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'prescriptions' } });
    return rows.map((r) => ({ ...r, prescriberName: um.get(r.prescriberId) ?? '—' }));
  }

  async cancelPrescription(ctx: AuthContext, id: string, reason: string) {
    const rx = await this.prisma.prescription.findUnique({ where: { id } });
    if (!rx) throw notFound('PRESCRIPTION_NOT_FOUND');
    if (rx.organizationId !== ctx.organizationId) throw forbidden('OTHER_ORG');
    await this.policy.assert(ctx, rx.patientId, 'CLINICAL');
    if (rx.status !== 'ACTIVE') throw conflict('NOT_ACTIVE', 'Prescription is not active');
    await this.prisma.$transaction(async (tx) => {
      await tx.prescription.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason } });
      await tx.prescriptionItem.updateMany({ where: { prescriptionId: id }, data: { status: 'CANCELLED' } });
      await tx.medicationScheduledDose.updateMany({ where: { prescriptionItem: { prescriptionId: id }, status: 'SCHEDULED' }, data: { status: 'CANCELLED', version: { increment: 1 } } });
      await this.timeline.record(tx, ctx, { patientId: rx.patientId, type: 'PRESCRIPTION_ISSUED', resourceType: 'Prescription', resourceId: id, summary: 'Prescription cancelled', status: 'CANCELLED', details: { reason } });
      await this.audit.log(ctx, { action: 'PRESCRIPTION_CANCELLED', resourceType: 'Prescription', resourceId: id, patientId: rx.patientId }, tx);
    });
    this.timeline.notifyChanged(rx.patientId, 'PRESCRIPTION_CANCELLED');
    return { ok: true };
  }

  /* ---- Scheduled doses & administration ---- */

  async doses(ctx: AuthContext, patientId: string, from?: Date, to?: Date): Promise<MedicationDose[]> {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const start = from ?? new Date(Date.now() - 12 * 3600000);
    const end = to ?? new Date(Date.now() + 24 * 3600000);
    const rows = await this.prisma.medicationScheduledDose.findMany({
      where: {
        patientId, scheduledAt: { gte: start, lte: end }, status: { not: 'CANCELLED' },
        ...(access.visibleOrgIds ? { prescriptionItem: { prescription: { organizationId: { in: access.visibleOrgIds } } } } : {}),
      },
      include: { prescriptionItem: { include: { medication: true, prescription: { select: { prescriberId: true } } } }, administration: true },
      orderBy: { scheduledAt: 'asc' },
      take: 200,
    });
    return this.hydrateDoses(patientId, rows);
  }

  private async hydrateDoses(patientId: string | null, rows: Prisma.MedicationScheduledDoseGetPayload<{ include: { prescriptionItem: { include: { medication: true; prescription: { select: { prescriberId: true } } } }; administration: true } }>[]): Promise<MedicationDose[]> {
    const patientIds = patientId ? [patientId] : [...new Set(rows.map((r) => r.patientId))];
    const allergies = await this.prisma.allergy.findMany({ where: { patientId: { in: patientIds }, status: 'ACTIVE' } });
    const userIds = [...new Set(rows.flatMap((r) => [r.prescriptionItem.prescription.prescriberId, r.administration?.nurseId].filter(Boolean) as string[]))];
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    return rows.map((r) => {
      const item = r.prescriptionItem;
      const warn = allergyConflicts(item.medication, allergies.filter((a) => a.patientId === r.patientId)).map((a) => `ALLERGY:${a.id}:${item.medicationId}|${a.substance}`);
      return {
        id: r.id,
        version: r.version,
        patientId: r.patientId,
        scheduledAt: r.scheduledAt.toISOString(),
        status: r.status,
        prescriptionItemId: item.id,
        medicationName: `${item.medication.name} ${item.medication.strength}`,
        activeIngredient: item.medication.activeIngredient,
        doseAmount: item.doseAmount.toString(),
        doseUnit: item.doseUnit,
        route: item.route,
        frequencyLabel: frequencyLabel(item.timesOfDay),
        instructions: item.instructions,
        prescriber: um.get(item.prescription.prescriberId) ?? '—',
        administration: r.administration
          ? { id: r.administration.id, status: r.administration.status, occurredAt: r.administration.occurredAt.toISOString(), recordedAt: r.administration.recordedAt.toISOString(), nurse: um.get(r.administration.nurseId) ?? '—', reason: r.administration.reason }
          : null,
        warnings: warn,
      } as MedicationDose & { version: number; patientId: string };
    });
  }

  /** Nurse worklist: scheduled doses for patients currently admitted in the nurse's hospital/department. */
  async worklist(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    const admissions = await this.prisma.hospitalAdmission.findMany({
      where: { hospitalId, status: 'ADMITTED', ...(ctx.departmentId ? { departmentId: ctx.departmentId } : {}) },
      include: { patient: true, department: true, beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } } },
    });
    const ids = admissions.map((a) => a.patientId);
    const rows = await this.prisma.medicationScheduledDose.findMany({
      where: { patientId: { in: ids }, hospitalId, status: 'SCHEDULED', scheduledAt: { gte: new Date(Date.now() - 12 * 3600000), lte: new Date(Date.now() + 12 * 3600000) } },
      include: { prescriptionItem: { include: { medication: true, prescription: { select: { prescriberId: true } } } }, administration: true },
      orderBy: { scheduledAt: 'asc' },
    });
    const doses = await this.hydrateDoses(null, rows);
    await this.audit.log(ctx, { action: 'MEDICATION_WORKLIST_VIEWED', metadata: { patients: ids.length } });
    return admissions.map((a) => ({
      patient: { id: a.patient.id, medicalId: a.patient.medicalId, firstName: a.patient.firstName, lastName: a.patient.lastName, dateOfBirth: a.patient.dateOfBirth },
      admissionId: a.id,
      department: a.department.name,
      bed: a.beds[0] ? `${a.beds[0].bed.room.number}-${a.beds[0].bed.label}` : null,
      doses: doses.filter((d) => (d as MedicationDose & { patientId: string }).patientId === a.patientId),
    }));
  }

  async recordAdministration(ctx: AuthContext, dto: RecordAdministrationDto) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    if (!dto.confirm) throw badRequest('CONFIRMATION_REQUIRED', 'Explicit confirmation is required');
    const dose = await this.prisma.medicationScheduledDose.findUnique({ where: { id: dto.doseId }, include: { prescriptionItem: { include: { medication: true, prescription: true } } } });
    if (!dose) throw notFound('DOSE_NOT_FOUND');
    await this.policy.assert(ctx, dose.patientId, 'CLINICAL');
    if (dose.hospitalId !== hospitalId) throw forbidden('DOSE_OTHER_FACILITY', 'This dose is scheduled at another facility');

    const item = dose.prescriptionItem;
    const c = dto.checks;
    if (!c.patient) throw badRequest('PATIENT_CHECK_REQUIRED', 'Patient identity must be verified');
    if (dto.status === 'ADMINISTERED' && !(c.patient && c.medication && c.dose && c.route && c.time)) {
      throw badRequest('CHECKS_INCOMPLETE', 'All five verification checks are required before recording an administration');
    }
    if (dto.status !== 'ADMINISTERED' && !dto.reason) throw badRequest('REASON_REQUIRED', 'A reason is required for this outcome');

    const occurredAt = new Date(dto.occurredAt);
    if (occurredAt.getTime() > Date.now() + 5 * 60000) throw badRequest('FUTURE_TIME', 'Administration time cannot be in the future');
    if (occurredAt.getTime() < dose.scheduledAt.getTime() - 24 * 3600000) throw badRequest('TIME_OUT_OF_RANGE', 'Administration time is too far from the scheduled time');

    // Discrepancy detection against the prescription
    const discrepancies: string[] = [];
    if (dto.status === 'ADMINISTERED') {
      if (dto.doseGiven !== undefined && Number(dto.doseGiven) !== Number(item.doseAmount)) discrepancies.push(`dose ${dto.doseGiven} ≠ prescribed ${item.doseAmount.toString()} ${item.doseUnit}`);
      if (dto.routeGiven && dto.routeGiven !== item.route) discrepancies.push(`route ${dto.routeGiven} ≠ prescribed ${item.route}`);
      const driftMin = Math.abs(occurredAt.getTime() - dose.scheduledAt.getTime()) / 60000;
      if (driftMin > 60) discrepancies.push(`given ${Math.round(driftMin)} min from schedule`);
      if (discrepancies.length && !dto.reason) throw conflict('DISCREPANCY_REASON_REQUIRED', 'Document the reason for the discrepancy with the prescription', { discrepancies });
      if (item.prescription.status !== 'ACTIVE' || item.status !== 'ACTIVE') throw conflict('PRESCRIPTION_INACTIVE', 'This prescription is no longer active');
    }
    const allergies = await this.prisma.allergy.findMany({ where: { patientId: dose.patientId, status: 'ACTIVE' } });
    const conflicts = allergyConflicts(item.medication, allergies).map((a) => `ALLERGY:${a.id}:${item.medicationId}`);
    const ack = new Set(dto.acknowledgedWarnings ?? []);
    const unacked = conflicts.filter((w) => !ack.has(w));
    if (dto.status === 'ADMINISTERED' && unacked.length) throw conflict('ALLERGY_WARNING', 'Acknowledge the documented allergy warning before recording', { warnings: unacked });

    try {
      const adm = await this.prisma.$transaction(async (tx) => {
        // Row lock + version check: concurrent attempts on the same dose serialize here.
        const locked = await tx.$queryRaw<{ status: string; version: number }[]>`SELECT status, version FROM medication_scheduled_doses WHERE id = ${dose.id}::uuid FOR UPDATE`;
        if (!locked[0] || locked[0].status !== 'SCHEDULED') throw conflict('DOSE_ALREADY_RECORDED', 'This dose has already been recorded');
        if (locked[0].version !== dto.doseVersion) throw conflict('STALE_VERSION', 'This dose changed since you opened it — refresh');
        const a = await tx.medicationAdministration.create({
          data: {
            doseId: dose.id, patientId: dose.patientId, organizationId, hospitalId, nurseId: ctx.userId, status: dto.status,
            doseGiven: dto.status === 'ADMINISTERED' ? `${dto.doseGiven ?? item.doseAmount.toString()} ${item.doseUnit}` : null,
            routeGiven: dto.status === 'ADMINISTERED' ? dto.routeGiven ?? item.route : null,
            occurredAt, reason: dto.reason ?? null, discrepancy: discrepancies.join('; ') || null,
            checks: c as unknown as Prisma.InputJsonValue, acknowledgedWarnings: [...ack], identificationMethod: dto.identificationMethod ?? null,
          },
        });
        await tx.medicationScheduledDose.update({ where: { id: dose.id }, data: { status: 'COMPLETED', version: { increment: 1 } } });
        await this.timeline.record(tx, ctx, {
          patientId: dose.patientId, type: 'MEDICATION_ADMINISTRATION', occurredAt, resourceType: 'MedicationAdministration', resourceId: a.id,
          summary: `${item.medication.name} ${item.medication.strength} — ${dto.status}`, status: dto.status,
          details: { scheduledAt: dose.scheduledAt.toISOString(), dose: a.doseGiven, route: a.routeGiven, reason: a.reason, discrepancy: a.discrepancy },
        });
        await this.audit.log(ctx, { action: 'MEDICATION_ADMINISTRATION_RECORDED', resourceType: 'MedicationAdministration', resourceId: a.id, patientId: dose.patientId, metadata: { status: dto.status, discrepancy: !!a.discrepancy, method: dto.identificationMethod } }, tx);
        if (dto.status !== 'ADMINISTERED' && dto.status !== 'DELAYED') {
          const team = await this.notifications.careTeam(dose.patientId, hospitalId, tx);
          await this.notifications.notifyMany(team, { kind: 'CARE_TEAM_UPDATE', title: 'Administration non réalisée', body: 'Une dose prévue n\'a pas été administrée pour un de vos patients.', link: `/patients/${dose.patientId}`, patientId: dose.patientId }, tx);
        }
        return a;
      });
      this.timeline.notifyChanged(dose.patientId, 'MEDICATION_ADMINISTRATION');
      return adm;
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw conflict('DOSE_ALREADY_RECORDED', 'This dose has already been recorded');
      throw e;
    }
  }

  async administrationHistory(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const rows = await this.prisma.medicationAdministration.findMany({
      where: { patientId, ...this.policy.orgFilter(access) },
      include: { dose: { include: { prescriptionItem: { include: { medication: true } } } } },
      orderBy: { occurredAt: 'desc' },
      take: 100,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.nurseId) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'administrations' } });
    return rows.map((r) => ({
      id: r.id, status: r.status, occurredAt: r.occurredAt, recordedAt: r.recordedAt, doseGiven: r.doseGiven, routeGiven: r.routeGiven, reason: r.reason,
      discrepancy: r.discrepancy, nurse: um.get(r.nurseId) ?? '—', medication: `${r.dose.prescriptionItem.medication.name} ${r.dose.prescriptionItem.medication.strength}`,
      scheduledAt: r.dose.scheduledAt,
    }));
  }

  /* ---- Vital signs ---- */

  async recordVitals(ctx: AuthContext, dto: RecordVitalsDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId, hospitalId } = requireTenant(ctx);
    const effectiveAt = dto.effectiveAt ? new Date(dto.effectiveAt) : new Date();
    if (effectiveAt.getTime() > Date.now() + 5 * 60000) throw badRequest('FUTURE_TIME', 'Observation time cannot be in the future');
    const evaluated = dto.vitals.map((v) => ({ ...v, result: checkVital(v.code, v.value) }));
    const invalid = evaluated.filter((v) => v.result === 'INVALID');
    if (invalid.length) throw badRequest('IMPLAUSIBLE_VALUE', `Implausible value(s): ${invalid.map((v) => `${v.code}=${v.value}`).join(', ')}`);
    const abnormal = evaluated.filter((v) => v.result === 'ABNORMAL');

    const rows = await this.prisma.$transaction(async (tx) => {
      const created = [];
      for (const v of evaluated) {
        created.push(await tx.observation.create({
          data: {
            patientId: dto.patientId, organizationId, hospitalId, authorId: ctx.userId, category: 'VITAL_SIGN', code: v.code,
            valueNumeric: new Prisma.Decimal(v.value), unit: VITAL_SIGNS[v.code].unit, interpretation: v.result, effectiveAt,
          },
        }));
      }
      if (dto.note) {
        await tx.clinicalNote.create({ data: { patientId: dto.patientId, organizationId, authorId: ctx.userId, authorRole: ctx.role, kind: 'NURSING', content: dto.note } });
      }
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: 'OBSERVATION_RECORDED', occurredAt: effectiveAt, resourceType: 'Observation', resourceId: created[0].id,
        summary: 'Vital signs recorded', status: abnormal.length ? 'ATTENTION' : 'ACTIVE',
        details: { values: Object.fromEntries(evaluated.map((v) => [v.code, v.value])), abnormal: abnormal.map((a) => a.code) },
      });
      await this.audit.log(ctx, { action: 'OBSERVATION_CREATED', resourceType: 'Observation', patientId: dto.patientId, metadata: { count: created.length, abnormal: abnormal.length } }, tx);
      if (abnormal.length) {
        const team = await this.notifications.careTeam(dto.patientId, hospitalId, tx);
        await this.notifications.notifyMany(team.filter((u) => u !== ctx.userId), { kind: 'CARE_TEAM_UPDATE', title: 'Constantes à vérifier', body: 'Des constantes hors plage ont été enregistrées pour un de vos patients.', link: `/patients/${dto.patientId}`, patientId: dto.patientId }, tx);
      }
      return created;
    });
    this.timeline.notifyChanged(dto.patientId, 'OBSERVATION_RECORDED');
    return { observations: rows, abnormal: abnormal.map((a) => a.code) };
  }

  async listObservations(ctx: AuthContext, patientId: string, code?: string) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const rows = await this.prisma.observation.findMany({
      where: { patientId, category: 'VITAL_SIGN', status: 'ACTIVE', ...(code ? { code } : {}), ...this.policy.orgFilter(access) },
      orderBy: { effectiveAt: 'desc' },
      take: 200,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.authorId))] } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'observations' } });
    return rows.map((r) => ({ ...r, valueNumeric: r.valueNumeric ? Number(r.valueNumeric) : null, authorName: um.get(r.authorId) ?? '—' }));
  }
}

/* ───────────────────────── Controllers ───────────────────────── */

@ApiTags('prescriptions')
@ApiBearerAuth()
@Controller()
export class MedicationController {
  constructor(private readonly svc: MedicationService) {}

  @Get('medications/catalog')
  catalog(@Query('q') q: string) { return this.svc.searchCatalog(q); }

  @Post('prescriptions/check') @HttpCode(200) @RequirePermissions(PERMISSIONS.PRESCRIPTION_CREATE)
  check(@Ctx() c: AuthContext, @Body() dto: CheckPrescriptionDto) { return this.svc.check(c, dto.patientId, dto.medicationIds); }

  @Post('prescriptions') @RequirePermissions(PERMISSIONS.PRESCRIPTION_CREATE)
  create(@Ctx() c: AuthContext, @Body() dto: CreatePrescriptionDto) { return this.svc.createPrescription(c, dto); }

  @Post('prescriptions/:id/cancel') @HttpCode(200) @RequirePermissions(PERMISSIONS.PRESCRIPTION_CREATE)
  cancel(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body('reason') reason: string) {
    if (typeof reason !== 'string' || reason.trim().length < 3) throw badRequest('REASON_REQUIRED', 'A cancellation reason is required');
    return this.svc.cancelPrescription(c, id, reason.trim().slice(0, 500));
  }

  @Get('patients/:id/prescriptions')
  list(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listPrescriptions(c, id); }

  @Get('patients/:id/doses')
  doses(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('from') from?: string, @Query('to') to?: string) {
    const f = from ? new Date(from) : undefined;
    const t = to ? new Date(to) : undefined;
    return this.svc.doses(c, id, f && !isNaN(+f) ? f : undefined, t && !isNaN(+t) ? t : undefined);
  }

  @Get('patients/:id/medication-administrations')
  history(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.administrationHistory(c, id); }

  @Get('medication-administrations/worklist') @RequirePermissions(PERMISSIONS.MEDADMIN_RECORD)
  worklist(@Ctx() c: AuthContext) { return this.svc.worklist(c); }

  @Post('medication-administrations') @RequirePermissions(PERMISSIONS.MEDADMIN_RECORD)
  record(@Ctx() c: AuthContext, @Body() dto: RecordAdministrationDto) { return this.svc.recordAdministration(c, dto); }

  @Post('observations') @RequirePermissions(PERMISSIONS.OBSERVATION_CREATE)
  vitals(@Ctx() c: AuthContext, @Body() dto: RecordVitalsDto) { return this.svc.recordVitals(c, dto); }

  @Get('patients/:id/observations')
  observations(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('code') code?: string) { return this.svc.listObservations(c, id, code); }
}
