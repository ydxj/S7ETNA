import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, Length, MaxLength, Min } from 'class-validator';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { NotificationsService } from '../notifications/notifications';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const SEVERITIES = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'] as const;
const VERIFICATIONS = ['PATIENT_REPORTED', 'IMPORTED', 'PROFESSIONALLY_VERIFIED'] as const;

/* ───────────────────────── DTOs ───────────────────────── */

export class CreateAllergyDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 120) substance: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(300) reaction?: string;
  @ApiProperty({ enum: SEVERITIES }) @IsIn(SEVERITIES) severity: (typeof SEVERITIES)[number];
  @ApiProperty({ enum: VERIFICATIONS }) @IsIn(VERIFICATIONS) verification: (typeof VERIFICATIONS)[number];
}
export class CreateConditionDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 160) name: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(12) code?: string;
  @ApiPropertyOptional({ enum: ['CHRONIC', 'SURGICAL_HISTORY', 'FAMILY_HISTORY', 'RISK_FACTOR'] }) @IsOptional() @IsIn(['CHRONIC', 'SURGICAL_HISTORY', 'FAMILY_HISTORY', 'RISK_FACTOR']) category?: string;
  @ApiProperty({ enum: SEVERITIES }) @IsIn(SEVERITIES) severity: (typeof SEVERITIES)[number];
  @ApiProperty({ enum: VERIFICATIONS }) @IsIn(VERIFICATIONS) verification: (typeof VERIFICATIONS)[number];
  @ApiPropertyOptional() @IsOptional() @IsDateString() onsetDate?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) notes?: string;
}
export class StartConsultationDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 500) chiefComplaint: string;
  @ApiPropertyOptional({ enum: ['CONSULTATION', 'EMERGENCY', 'INPATIENT', 'FOLLOW_UP'] }) @IsOptional() @IsIn(['CONSULTATION', 'EMERGENCY', 'INPATIENT', 'FOLLOW_UP']) type?: 'CONSULTATION' | 'EMERGENCY' | 'INPATIENT' | 'FOLLOW_UP';
  @ApiPropertyOptional() @IsOptional() @IsUUID() appointmentId?: string;
}
export class UpdateConsultationDto {
  @ApiProperty({ description: 'Optimistic concurrency version from the last read' }) @Type(() => Number) @IsInt() @Min(1) version: number;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) findings?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(4000) treatmentPlan?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) followUp?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) dietaryInstructions?: string;
}
export class CreateDiagnosisDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() encounterId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(12) code?: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 300) description: string;
}
export class CreateNoteDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() encounterId?: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 8000) content: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() confidential?: boolean;
}
export class AmendDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 500) reason: string;
  @ApiProperty({ enum: ['AMEND', 'ENTERED_IN_ERROR', 'RESOLVE'] }) @IsIn(['AMEND', 'ENTERED_IN_ERROR', 'RESOLVE']) action: 'AMEND' | 'ENTERED_IN_ERROR' | 'RESOLVE';
  @ApiPropertyOptional({ description: 'Replacement field values when action = AMEND' }) @IsOptional() @IsObject() changes?: Record<string, string>;
}

/* ───────────────────────── Service ───────────────────────── */

type Amendable = 'diagnosis' | 'allergy' | 'condition' | 'clinicalNote';
const AMEND_FIELDS: Record<Amendable, string[]> = {
  diagnosis: ['code', 'description'],
  allergy: ['substance', 'reaction', 'severity'],
  condition: ['name', 'code', 'severity', 'notes'],
  clinicalNote: ['content'],
};
const AMEND_PERMISSION = {
  diagnosis: PERMISSIONS.DIAGNOSIS_CREATE,
  allergy: PERMISSIONS.ALLERGY_RECORD,
  condition: PERMISSIONS.CONDITION_RECORD,
  clinicalNote: PERMISSIONS.CLINICAL_NOTE_CREATE,
} as const;

@Injectable()
export class ClinicalRecordsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly notifications: NotificationsService,
  ) {}

  private async authors(ids: string[]) {
    const users = await this.prisma.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, displayName: true } });
    return new Map(users.map((u) => [u.id, u.displayName]));
  }

  private async readSection<T extends { authorId?: string; organizationId?: string | null }>(ctx: AuthContext, patientId: string, section: string, fetch: (orgFilter: object, nullableFilter: object, canConfidential: boolean) => Promise<T[]>) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const rows = await fetch(this.policy.orgFilter(access), this.policy.orgFilter(access, true), access.canReadConfidential);
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section, count: rows.length } });
    const names = await this.authors(rows.map((r) => r.authorId).filter(Boolean) as string[]);
    return rows.map((r) => ({ ...r, authorName: r.authorId ? names.get(r.authorId) ?? null : null }));
  }

  listAllergies(ctx: AuthContext, patientId: string) {
    return this.readSection(ctx, patientId, 'allergies', (_o, n) => this.prisma.allergy.findMany({ where: { patientId, ...n }, orderBy: [{ status: 'asc' }, { recordedAt: 'desc' }] }));
  }
  listConditions(ctx: AuthContext, patientId: string) {
    return this.readSection(ctx, patientId, 'conditions', (_o, n) => this.prisma.condition.findMany({ where: { patientId, ...n }, orderBy: [{ status: 'asc' }, { recordedAt: 'desc' }] }));
  }
  listDiagnoses(ctx: AuthContext, patientId: string) {
    return this.readSection(ctx, patientId, 'diagnoses', (o) => this.prisma.diagnosis.findMany({ where: { patientId, ...o }, orderBy: { recordedAt: 'desc' } }));
  }
  listNotes(ctx: AuthContext, patientId: string) {
    return this.readSection(ctx, patientId, 'notes', (o, _n, conf) =>
      this.prisma.clinicalNote.findMany({ where: { patientId, ...o, ...(conf ? {} : { confidential: false }) }, orderBy: { recordedAt: 'desc' }, take: 100 }),
    );
  }
  async listEncounters(ctx: AuthContext, patientId: string) {
    const rows = await this.readSection(ctx, patientId, 'consultations', (o) =>
      this.prisma.encounter.findMany({ where: { patientId, ...o }, orderBy: { startedAt: 'desc' }, take: 50, include: { diagnoses: true } }),
    );
    const names = await this.authors(rows.map((r) => r.practitionerId));
    const hospitals = await this.prisma.hospital.findMany({ where: { id: { in: rows.map((r) => r.hospitalId) } }, select: { id: true, name: true, city: true } });
    const hm = new Map(hospitals.map((h) => [h.id, h]));
    return rows.map((r) => ({ ...r, practitionerName: names.get(r.practitionerId) ?? '—', hospital: hm.get(r.hospitalId) ?? null }));
  }

  async createAllergy(ctx: AuthContext, dto: CreateAllergyDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId } = requireTenant(ctx);
    const row = await this.prisma.$transaction(async (tx) => {
      const a = await tx.allergy.create({
        data: { ...dto, substanceKey: dto.substance.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''), organizationId, authorId: ctx.userId },
      });
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'ALLERGY_RECORDED', resourceType: 'Allergy', resourceId: a.id, summary: `Allergy: ${a.substance}`, details: { severity: a.severity, verification: a.verification } });
      await this.audit.log(ctx, { action: 'ALLERGY_RECORDED', resourceType: 'Allergy', resourceId: a.id, patientId: dto.patientId }, tx);
      return a;
    });
    this.timeline.notifyChanged(dto.patientId, 'ALLERGY_RECORDED');
    return row;
  }

  async createCondition(ctx: AuthContext, dto: CreateConditionDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId } = requireTenant(ctx);
    const row = await this.prisma.$transaction(async (tx) => {
      const c = await tx.condition.create({
        data: { ...dto, category: dto.category ?? 'CHRONIC', onsetDate: dto.onsetDate ? new Date(dto.onsetDate) : null, organizationId, authorId: ctx.userId },
      });
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'CONDITION_RECORDED', resourceType: 'Condition', resourceId: c.id, summary: `Condition: ${c.name}`, details: { category: c.category } });
      await this.audit.log(ctx, { action: 'CONDITION_RECORDED', resourceType: 'Condition', resourceId: c.id, patientId: dto.patientId }, tx);
      return c;
    });
    this.timeline.notifyChanged(dto.patientId, 'CONDITION_RECORDED');
    return row;
  }

  /* ---- Consultations (encounters) ---- */

  async startConsultation(ctx: AuthContext, dto: StartConsultationDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId, hospitalId } = requireTenant(ctx);
    const enc = await this.prisma.$transaction(async (tx) => {
      const e = await tx.encounter.create({
        data: {
          patientId: dto.patientId, organizationId, hospitalId, departmentId: ctx.departmentId, practitionerId: ctx.userId,
          type: dto.type ?? 'CONSULTATION', chiefComplaint: dto.chiefComplaint,
        },
      });
      if (dto.appointmentId) {
        await tx.appointment.updateMany({ where: { id: dto.appointmentId, patientId: dto.patientId, hospitalId, status: { in: ['BOOKED', 'CHECKED_IN'] } }, data: { status: 'COMPLETED' } });
      }
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'ENCOUNTER_STARTED', resourceType: 'Encounter', resourceId: e.id, summary: 'Consultation started', details: { type: e.type } });
      await this.audit.log(ctx, { action: 'ENCOUNTER_CREATED', resourceType: 'Encounter', resourceId: e.id, patientId: dto.patientId }, tx);
      return e;
    });
    this.timeline.notifyChanged(dto.patientId, 'ENCOUNTER_STARTED');
    return enc;
  }

  async getConsultation(ctx: AuthContext, id: string) {
    const e = await this.prisma.encounter.findUnique({
      where: { id },
      include: { diagnoses: { orderBy: { recordedAt: 'desc' } }, prescriptions: { include: { items: { include: { medication: true } } } }, labOrders: true, notes: { where: { confidential: false } } },
    });
    if (!e) throw notFound('ENCOUNTER_NOT_FOUND');
    const access = await this.policy.assert(ctx, e.patientId, 'SELF_OR_CLINICAL');
    if (access.visibleOrgIds && !access.visibleOrgIds.includes(e.organizationId)) throw forbidden('NO_PATIENT_ACCESS');
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId: e.patientId, resourceType: 'Encounter', resourceId: id });
    const names = await this.authors([e.practitionerId]);
    return { ...e, practitionerName: names.get(e.practitionerId) };
  }

  /** Doctors can continue the same consultation from desktop or mobile; version checks prevent lost updates. */
  async updateConsultation(ctx: AuthContext, id: string, dto: UpdateConsultationDto) {
    const e = await this.prisma.encounter.findUnique({ where: { id } });
    if (!e) throw notFound('ENCOUNTER_NOT_FOUND');
    if (e.practitionerId !== ctx.userId) throw forbidden('NOT_ENCOUNTER_AUTHOR', 'Only the responsible practitioner can edit this consultation');
    if (e.status !== 'IN_PROGRESS') throw conflict('ENCOUNTER_CLOSED', 'Completed consultations cannot be edited — add an amendment note instead');
    const { version, ...fields } = dto;
    const r = await this.prisma.encounter.updateMany({ where: { id, version: Number(version) }, data: { ...fields, version: { increment: 1 } } });
    if (r.count !== 1) throw conflict('STALE_VERSION', 'This consultation was updated on another device. Reload to see the latest version.');
    await this.audit.log(ctx, { action: 'ENCOUNTER_UPDATED', resourceType: 'Encounter', resourceId: id, patientId: e.patientId, metadata: { fields: Object.keys(fields) } });
    this.timeline.notifyChanged(e.patientId, 'ENCOUNTER_UPDATED');
    return this.prisma.encounter.findUnique({ where: { id } });
  }

  async completeConsultation(ctx: AuthContext, id: string) {
    const e = await this.prisma.encounter.findUnique({ where: { id } });
    if (!e) throw notFound('ENCOUNTER_NOT_FOUND');
    if (e.practitionerId !== ctx.userId) throw forbidden('NOT_ENCOUNTER_AUTHOR');
    if (e.status !== 'IN_PROGRESS') throw conflict('ENCOUNTER_CLOSED', 'Already completed');
    const done = await this.prisma.$transaction(async (tx) => {
      const u = await tx.encounter.update({ where: { id }, data: { status: 'COMPLETED', completedAt: new Date(), version: { increment: 1 } } });
      await this.timeline.record(tx, ctx, { patientId: e.patientId, type: 'ENCOUNTER_COMPLETED', resourceType: 'Encounter', resourceId: id, summary: 'Consultation completed', details: { followUp: !!u.followUp } });
      await this.audit.log(ctx, { action: 'ENCOUNTER_COMPLETED', resourceType: 'Encounter', resourceId: id, patientId: e.patientId }, tx);
      const patientUser = await this.notifications.patientUserId(e.patientId, tx);
      if (patientUser) await this.notifications.create({ userId: patientUser, kind: 'CARE_TEAM_UPDATE', title: 'S7ETNA', body: 'Un nouveau compte rendu est disponible dans votre dossier.', patientId: e.patientId, link: '/record' }, tx);
      return u;
    });
    this.timeline.notifyChanged(e.patientId, 'ENCOUNTER_COMPLETED');
    return done;
  }

  async createDiagnosis(ctx: AuthContext, dto: CreateDiagnosisDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId } = requireTenant(ctx);
    if (dto.encounterId) await this.assertOwnOpenEncounter(ctx, dto.encounterId, dto.patientId);
    const row = await this.prisma.$transaction(async (tx) => {
      const d = await tx.diagnosis.create({ data: { ...dto, organizationId, authorId: ctx.userId, verification: 'PROFESSIONALLY_VERIFIED' } });
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'DIAGNOSIS_RECORDED', resourceType: 'Diagnosis', resourceId: d.id, summary: d.code ? `${d.code} — ${d.description}` : d.description });
      await this.audit.log(ctx, { action: 'DIAGNOSIS_CREATED', resourceType: 'Diagnosis', resourceId: d.id, patientId: dto.patientId }, tx);
      return d;
    });
    this.timeline.notifyChanged(dto.patientId, 'DIAGNOSIS_RECORDED');
    return row;
  }

  async createNote(ctx: AuthContext, dto: CreateNoteDto, kind: 'CLINICAL' | 'NURSING') {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId } = requireTenant(ctx);
    if (dto.confidential && kind !== 'CLINICAL') throw badRequest('CONFIDENTIAL_NOT_ALLOWED', 'Only clinical notes can be confidential');
    const row = await this.prisma.$transaction(async (tx) => {
      const n = await tx.clinicalNote.create({
        data: { patientId: dto.patientId, encounterId: dto.encounterId, organizationId, authorId: ctx.userId, authorRole: ctx.role, kind, content: dto.content, confidential: !!dto.confidential },
      });
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: kind === 'NURSING' ? 'NURSING_NOTE_ADDED' : 'CLINICAL_NOTE_ADDED', resourceType: 'ClinicalNote', resourceId: n.id,
        summary: kind === 'NURSING' ? 'Nursing observation' : n.confidential ? 'Confidential clinical note' : 'Clinical note',
        details: n.confidential ? {} : { excerpt: n.content.slice(0, 140) },
      });
      await this.audit.log(ctx, { action: kind === 'NURSING' ? 'NURSING_NOTE_CREATED' : 'CLINICAL_NOTE_CREATED', resourceType: 'ClinicalNote', resourceId: n.id, patientId: dto.patientId }, tx);
      return n;
    });
    this.timeline.notifyChanged(dto.patientId, 'NOTE_ADDED');
    return row;
  }

  private async assertOwnOpenEncounter(ctx: AuthContext, encounterId: string, patientId: string) {
    const enc = await this.prisma.encounter.findUnique({ where: { id: encounterId } });
    if (!enc || enc.patientId !== patientId) throw badRequest('ENCOUNTER_MISMATCH', 'Encounter does not belong to this patient');
    if (enc.organizationId !== ctx.organizationId) throw forbidden('ENCOUNTER_OTHER_ORG');
  }

  /**
   * Amendment never overwrites: the original row is kept (status AMENDED / ENTERED_IN_ERROR /
   * RESOLVED) and, for AMEND, a new version is created pointing at it via supersedesId.
   */
  async amend(ctx: AuthContext, type: Amendable, id: string, dto: AmendDto) {
    if (!ctx.permissions.includes(AMEND_PERMISSION[type])) throw forbidden('PERMISSION_DENIED');
    const delegate = (this.prisma as unknown as Record<string, { findUnique: (a: object) => Promise<Record<string, unknown> | null> }>)[type];
    const original = await delegate.findUnique({ where: { id } });
    if (!original) throw notFound('RECORD_NOT_FOUND');
    const patientId = original.patientId as string;
    await this.policy.assert(ctx, patientId, 'CLINICAL');
    if (original.organizationId && original.organizationId !== ctx.organizationId) throw forbidden('AMEND_OTHER_ORG', 'Records can only be amended by their originating organization');
    if (original.status !== 'ACTIVE') throw conflict('NOT_ACTIVE', 'Only active records can be amended');
    if (dto.action === 'RESOLVE' && !['condition', 'diagnosis'].includes(type)) throw badRequest('INVALID_ACTION', 'Only conditions and diagnoses can be resolved');

    const result = await this.prisma.$transaction(async (tx) => {
      const t = (tx as unknown as Record<string, { update: (a: object) => Promise<unknown>; create: (a: object) => Promise<{ id: string }> }>)[type];
      const newStatus = dto.action === 'AMEND' ? 'AMENDED' : dto.action === 'RESOLVE' ? 'RESOLVED' : 'ENTERED_IN_ERROR';
      await t.update({ where: { id }, data: { status: newStatus, amendReason: dto.reason } });
      let replacement: { id: string } | null = null;
      if (dto.action === 'AMEND') {
        const changes = Object.fromEntries(Object.entries(dto.changes ?? {}).filter(([k]) => AMEND_FIELDS[type].includes(k)));
        if (!Object.keys(changes).length) throw badRequest('NO_CHANGES', 'Provide at least one field to amend');
        const { id: _id, recordedAt: _r, status: _s, amendReason: _a, supersedesId: _p, ...copy } = original;
        const data: Record<string, unknown> = { ...copy, ...changes, status: 'ACTIVE', supersedesId: id, amendReason: dto.reason, authorId: ctx.userId };
        if (type === 'allergy' && changes.substance) data.substanceKey = String(changes.substance).toLowerCase();
        replacement = await t.create({ data: data as Prisma.InputJsonObject });
      }
      await this.timeline.record(tx, ctx, {
        patientId, type: type === 'diagnosis' ? 'DIAGNOSIS_AMENDED' : 'CLINICAL_NOTE_ADDED', resourceType: type, resourceId: replacement?.id ?? id,
        summary: `${type} ${newStatus.toLowerCase().replace(/_/g, ' ')}`, status: newStatus, details: { reason: dto.reason, previousId: id },
      });
      await this.audit.log(ctx, { action: 'MEDICAL_RECORD_AMENDED', resourceType: type, resourceId: id, patientId, metadata: { action: dto.action, replacementId: replacement?.id } }, tx);
      return { originalId: id, status: newStatus, replacementId: replacement?.id ?? null };
    });
    this.timeline.notifyChanged(patientId, 'RECORD_AMENDED');
    return result;
  }

  /** Full version chain for a record (oldest → newest). */
  async history(ctx: AuthContext, type: Amendable, id: string) {
    const delegate = (this.prisma as unknown as Record<string, { findUnique: (a: object) => Promise<Record<string, unknown> | null> }>)[type];
    const start = await delegate.findUnique({ where: { id } });
    if (!start) throw notFound('RECORD_NOT_FOUND');
    await this.policy.assert(ctx, start.patientId as string, 'SELF_OR_CLINICAL');
    const chain: Record<string, unknown>[] = [start];
    let cur = start;
    while (cur.supersedesId) {
      const prev = await delegate.findUnique({ where: { id: cur.supersedesId } });
      if (!prev) break;
      chain.unshift(prev);
      cur = prev;
    }
    cur = start;
    for (;;) {
      const next = await (this.prisma as unknown as Record<string, { findFirst: (a: object) => Promise<Record<string, unknown> | null> }>)[type].findFirst({ where: { supersedesId: cur.id } });
      if (!next) break;
      chain.push(next);
      cur = next;
    }
    return chain;
  }
}

/* ───────────────────────── Controllers ───────────────────────── */

@ApiTags('medical-records')
@ApiBearerAuth()
@Controller()
export class ClinicalRecordsController {
  constructor(private readonly svc: ClinicalRecordsService) {}

  @Get('patients/:id/allergies') allergies(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listAllergies(c, id); }
  @Get('patients/:id/conditions') conditions(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listConditions(c, id); }
  @Get('patients/:id/diagnoses') diagnoses(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listDiagnoses(c, id); }
  @Get('patients/:id/notes') notes(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listNotes(c, id); }
  @Get('patients/:id/consultations') consultations(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.listEncounters(c, id); }

  @Post('allergies') @RequirePermissions(PERMISSIONS.ALLERGY_RECORD)
  createAllergy(@Ctx() c: AuthContext, @Body() dto: CreateAllergyDto) { return this.svc.createAllergy(c, dto); }

  @Post('conditions') @RequirePermissions(PERMISSIONS.CONDITION_RECORD)
  createCondition(@Ctx() c: AuthContext, @Body() dto: CreateConditionDto) { return this.svc.createCondition(c, dto); }

  @Post('consultations') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  start(@Ctx() c: AuthContext, @Body() dto: StartConsultationDto) { return this.svc.startConsultation(c, dto); }

  @Get('consultations/:id')
  get(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.getConsultation(c, id); }

  @Patch('consultations/:id') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  update(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateConsultationDto) { return this.svc.updateConsultation(c, id, dto); }

  @Post('consultations/:id/complete') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  complete(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.completeConsultation(c, id); }

  @Post('diagnoses') @RequirePermissions(PERMISSIONS.DIAGNOSIS_CREATE)
  diagnosis(@Ctx() c: AuthContext, @Body() dto: CreateDiagnosisDto) { return this.svc.createDiagnosis(c, dto); }

  @Post('clinical-notes') @RequirePermissions(PERMISSIONS.CLINICAL_NOTE_CREATE)
  note(@Ctx() c: AuthContext, @Body() dto: CreateNoteDto) { return this.svc.createNote(c, dto, 'CLINICAL'); }

  @Post('nursing-notes') @RequirePermissions(PERMISSIONS.NURSING_NOTE_CREATE)
  nursingNote(@Ctx() c: AuthContext, @Body() dto: CreateNoteDto) { return this.svc.createNote(c, { ...dto, confidential: false }, 'NURSING'); }

  @Post('records/:type/:id/amend')
  amend(@Ctx() c: AuthContext, @Param('type') type: string, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AmendDto) {
    if (!['diagnosis', 'allergy', 'condition', 'clinicalNote'].includes(type)) throw badRequest('INVALID_TYPE', 'Unsupported record type');
    return this.svc.amend(c, type as Amendable, id, dto);
  }

  @Get('records/:type/:id/history')
  history(@Ctx() c: AuthContext, @Param('type') type: string, @Param('id', ParseUUIDPipe) id: string) {
    if (!['diagnosis', 'allergy', 'condition', 'clinicalNote'].includes(type)) throw badRequest('INVALID_TYPE', 'Unsupported record type');
    return this.svc.history(c, type as Amendable, id);
  }
}
