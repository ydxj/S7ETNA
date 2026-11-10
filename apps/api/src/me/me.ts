import { Body, Controller, Delete, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { ConsentScope } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx, forbidden, notFound } from '../common/common';
import { toIdentity } from '../patients/patients.service';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';
import { MedicationService } from '../clinical/medication';

class ConsentDto {
  @ApiProperty({ enum: ['NETWORK_SHARING', 'ORGANIZATION_SHARING', 'AI_ASSISTANT_CONTEXT'] }) @IsIn(['NETWORK_SHARING', 'ORGANIZATION_SHARING', 'AI_ASSISTANT_CONTEXT']) scope: ConsentScope;
  @ApiPropertyOptional() @IsOptional() @IsUUID() organizationId?: string;
  @ApiProperty() @IsBoolean() granted: boolean;
}
class ReportedAllergyDto {
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(2, 120) substance: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reaction?: string;
}
class CorrectionDto {
  @ApiProperty() @IsString() @Length(2, 40) resourceType: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() resourceId?: string;
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(10, 2000) message: string;
}

function requirePatient(ctx: AuthContext): string {
  if (ctx.role !== 'PATIENT' || !ctx.patientId) throw forbidden('PATIENT_ONLY', 'Patient account required');
  return ctx.patientId;
}

/**
 * Patient self-service. Reads of the clinical record reuse the generic patient endpoints
 * (the access policy grants SELF); this module adds what only a patient can do about
 * themselves: consent, devices, access history, self-reported data, correction requests.
 */
@Injectable()
export class MeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly medication: MedicationService,
  ) {}

  async overview(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    const now = new Date();
    const [patient, nextAppt, cards, unread, recent] = await Promise.all([
      this.prisma.patient.findUniqueOrThrow({ where: { id: patientId } }),
      this.prisma.appointment.findFirst({ where: { patientId, startsAt: { gte: now }, status: { in: ['BOOKED', 'CHECKED_IN'] } }, orderBy: { startsAt: 'asc' } }),
      this.prisma.nfcCard.findMany({ where: { patientId }, orderBy: { issuedAt: 'desc' }, take: 3 }),
      this.prisma.notification.count({ where: { userId: ctx.userId, readAt: null } }),
      this.prisma.timelineEvent.findMany({ where: { patientId }, orderBy: { occurredAt: 'desc' }, take: 5 }),
    ]);
    const doses = await this.medication.doses(ctx, patientId, new Date(now.getTime() - 2 * 3600000), new Date(now.getTime() + 24 * 3600000));
    let appointment = null;
    if (nextAppt) {
      const [doc, hosp] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: nextAppt.practitionerId }, select: { displayName: true } }),
        this.prisma.hospital.findUnique({ where: { id: nextAppt.hospitalId }, select: { name: true, city: true } }),
      ]);
      appointment = { ...nextAppt, practitionerName: doc?.displayName, hospital: hosp };
    }
    return {
      patient: toIdentity(patient),
      nextAppointment: appointment,
      reminders: doses.filter((d) => !d.administration).slice(0, 6),
      card: cards.find((c) => c.status === 'ACTIVE') ? { status: 'ACTIVE', serial: cards.find((c) => c.status === 'ACTIVE')!.serial } : { status: cards[0]?.status ?? 'NONE', serial: cards[0]?.serial ?? null },
      unreadNotifications: unread,
      recentActivity: await this.timeline.hydrate(recent),
    };
  }

  async appointments(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    const rows = await this.prisma.appointment.findMany({ where: { patientId }, orderBy: { startsAt: 'desc' }, take: 50 });
    const [docs, hosps] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.practitionerId) } }, select: { id: true, displayName: true } }),
      this.prisma.hospital.findMany({ where: { id: { in: rows.map((r) => r.hospitalId) } }, select: { id: true, name: true, city: true } }),
    ]);
    const dm = new Map(docs.map((d) => [d.id, d.displayName]));
    const hm = new Map(hosps.map((h) => [h.id, h]));
    return rows.map((r) => ({ ...r, practitionerName: dm.get(r.practitionerId), hospital: hm.get(r.hospitalId) }));
  }

  async facilities(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    const rels = await this.prisma.careRelationship.findMany({ where: { patientId, endedAt: null }, select: { organizationId: true } });
    return this.prisma.hospital.findMany({ where: { organizationId: { in: rels.map((r) => r.organizationId) } }, select: { id: true, name: true, city: true } });
  }

  /** Who looked at my record — professional, role, facility, when (not what they changed). */
  async accessHistory(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    const rows = await this.prisma.auditLog.findMany({
      where: {
        patientId,
        actorId: { not: ctx.userId },
        action: { in: ['PATIENT_RECORD_ACCESS', 'PATIENT_IDENTIFIED_NFC', 'PATIENT_IDENTIFIED_QR', 'PATIENT_IDENTIFIED_MEDICAL_ID', 'EMERGENCY_ACCESS_GRANTED', 'EMERGENCY_SUMMARY_VIEWED', 'PATIENT_HEADER_VIEWED'] },
      },
      orderBy: { id: 'desc' },
      take: 200,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.actorId!).filter(Boolean) } }, select: { id: true, displayName: true } });
    const hosps = await this.prisma.hospital.findMany({ where: { id: { in: rows.map((r) => r.hospitalId!).filter(Boolean) } }, select: { id: true, name: true, city: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    const hm = new Map(hosps.map((h) => [h.id, h]));
    // Collapse bursts (one profile open = several section reads) into one row per actor per 10 minutes.
    const out: { at: Date; actor: string; role: string | null; facility: unknown; action: string; emergency: boolean }[] = [];
    for (const r of rows) {
      const last = out[out.length - 1];
      const emergency = r.action.startsWith('EMERGENCY');
      if (last && !emergency && last.actor === (um.get(r.actorId!) ?? '—') && Math.abs(last.at.getTime() - r.occurredAt.getTime()) < 600000) continue;
      out.push({ at: r.occurredAt, actor: um.get(r.actorId!) ?? '—', role: r.actorRole, facility: r.hospitalId ? hm.get(r.hospitalId) ?? null : null, action: r.action, emergency });
    }
    return out.slice(0, 60);
  }

  async consents(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    const rows = await this.prisma.patientConsent.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
    const current: Record<string, { granted: boolean; at: Date }> = {};
    for (const r of rows) {
      const key = r.scope + (r.organizationId ? `:${r.organizationId}` : '');
      if (!current[key] && !r.withdrawnAt) current[key] = { granted: r.granted, at: r.createdAt };
    }
    return { current, history: rows };
  }

  async setConsent(ctx: AuthContext, dto: ConsentDto) {
    const patientId = requirePatient(ctx);
    const row = await this.prisma.patientConsent.create({ data: { patientId, scope: dto.scope, organizationId: dto.organizationId ?? null, granted: dto.granted, recordedById: ctx.userId } });
    await this.audit.log(ctx, { action: 'CONSENT_CHANGED', patientId, resourceType: 'PatientConsent', resourceId: row.id, metadata: { scope: dto.scope, granted: dto.granted } });
    return row;
  }

  async devices(ctx: AuthContext) {
    return this.prisma.device.findMany({ where: { userId: ctx.userId }, orderBy: { lastSeenAt: 'desc' } });
  }

  async revokeDevice(ctx: AuthContext, id: string) {
    const d = await this.prisma.device.findUnique({ where: { id } });
    if (!d || d.userId !== ctx.userId) throw notFound('DEVICE_NOT_FOUND');
    await this.prisma.$transaction([
      this.prisma.device.update({ where: { id }, data: { revokedAt: new Date() } }),
      this.prisma.refreshToken.updateMany({ where: { deviceId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log(ctx, { action: 'DEVICE_REVOKED', resourceType: 'Device', resourceId: id });
    return { ok: true };
  }

  async reportAllergy(ctx: AuthContext, dto: ReportedAllergyDto) {
    const patientId = requirePatient(ctx);
    const row = await this.prisma.$transaction(async (tx) => {
      const a = await tx.allergy.create({
        data: { patientId, organizationId: null, authorId: ctx.userId, substance: dto.substance, substanceKey: dto.substance.toLowerCase(), reaction: dto.reaction, severity: 'MODERATE', verification: 'PATIENT_REPORTED' },
      });
      const rel = await tx.careRelationship.findFirst({ where: { patientId, endedAt: null }, orderBy: { createdAt: 'asc' } });
      if (rel) {
        await tx.timelineEvent.create({
          data: { patientId, type: 'ALLERGY_RECORDED', occurredAt: new Date(), organizationId: rel.organizationId, actorId: ctx.userId, resourceType: 'Allergy', resourceId: a.id, summary: `Allergy reported by patient: ${a.substance}`, details: { verification: 'PATIENT_REPORTED' } },
        });
      }
      await this.audit.log(ctx, { action: 'ALLERGY_SELF_REPORTED', patientId, resourceType: 'Allergy', resourceId: a.id }, tx);
      return a;
    });
    this.timeline.notifyChanged(patientId, 'ALLERGY_RECORDED');
    return row;
  }

  async requestCorrection(ctx: AuthContext, dto: CorrectionDto) {
    const patientId = requirePatient(ctx);
    const row = await this.prisma.correctionRequest.create({ data: { patientId, ...dto } });
    await this.audit.log(ctx, { action: 'CORRECTION_REQUESTED', patientId, resourceType: 'CorrectionRequest', resourceId: row.id });
    return row;
  }

  async corrections(ctx: AuthContext) {
    const patientId = requirePatient(ctx);
    return this.prisma.correctionRequest.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
  }
}

@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MeController {
  constructor(private readonly svc: MeService) {}

  @Get('overview') overview(@Ctx() c: AuthContext) { return this.svc.overview(c); }
  @Get('appointments') appointments(@Ctx() c: AuthContext) { return this.svc.appointments(c); }
  @Get('facilities') facilities(@Ctx() c: AuthContext) { return this.svc.facilities(c); }
  @Get('access-history') accessHistory(@Ctx() c: AuthContext) { return this.svc.accessHistory(c); }
  @Get('consents') consents(@Ctx() c: AuthContext) { return this.svc.consents(c); }
  @Post('consents') setConsent(@Ctx() c: AuthContext, @Body() dto: ConsentDto) { return this.svc.setConsent(c, dto); }
  @Get('devices') devices(@Ctx() c: AuthContext) { return this.svc.devices(c); }
  @Delete('devices/:id') @HttpCode(200) revokeDevice(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.revokeDevice(c, id); }
  @Post('allergies') reportAllergy(@Ctx() c: AuthContext, @Body() dto: ReportedAllergyDto) { return this.svc.reportAllergy(c, dto); }
  @Get('corrections') corrections(@Ctx() c: AuthContext) { return this.svc.corrections(c); }
  @Post('corrections') requestCorrection(@Ctx() c: AuthContext, @Body() dto: CorrectionDto) { return this.svc.requestCorrection(c, dto); }
}
