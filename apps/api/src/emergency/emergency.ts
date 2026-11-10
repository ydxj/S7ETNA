import { Body, Controller, Get, Headers, HttpCode, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@s7etna/shared-types';
import { EMERGENCY_REASONS } from '@s7etna/validation';
import { Transform } from 'class-transformer';
import { IsIn, IsString, IsUUID, Length } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { AuthContext, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { loadConfig } from '../config/config';
import { NotificationsService } from '../notifications/notifications';
import { toIdentity } from '../patients/patients.service';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

class EmergencyRequestDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty({ enum: EMERGENCY_REASONS }) @IsIn(EMERGENCY_REASONS) reason: (typeof EMERGENCY_REASONS)[number];
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @Length(15, 1000) justification: string;
}
class ReviewDto {
  @ApiProperty({ enum: ['JUSTIFIED', 'UNJUSTIFIED', 'NEEDS_FOLLOW_UP'] }) @IsIn(['JUSTIFIED', 'UNJUSTIFIED', 'NEEDS_FOLLOW_UP']) outcome: string;
}

const ABUSE_THRESHOLD_24H = 3;

/**
 * Break-the-glass access. The NFC card or QR code is never itself a permission: the
 * professional must be authenticated, hold the emergency permission, re-confirm their password,
 * state a reason, and the session expires automatically. Every grant notifies the patient and
 * the facility administrators and is queued for after-the-fact review.
 */
@Injectable()
export class EmergencyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly notifications: NotificationsService,
    private readonly auth: AuthService,
  ) {}

  async request(ctx: AuthContext, dto: EmergencyRequestDto, reauthToken?: string) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    if (ctx.role === 'NURSE' && !ctx.emergencyCapable) throw forbidden('NOT_EMERGENCY_CAPABLE', 'Your account is not enabled for emergency access');
    await this.auth.verifyReauth(ctx, reauthToken);
    const patient = await this.prisma.patient.findUnique({ where: { id: dto.patientId } });
    if (!patient) throw notFound('PATIENT_NOT_FOUND');

    const recent = await this.prisma.emergencyAccessSession.count({ where: { userId: ctx.userId, createdAt: { gte: new Date(Date.now() - 86400000) } } });
    const flagged = recent >= ABUSE_THRESHOLD_24H;
    const expiresAt = new Date(Date.now() + loadConfig().emergencyTtlMinutes * 60000);

    const session = await this.prisma.$transaction(async (tx) => {
      const s = await tx.emergencyAccessSession.create({
        data: { patientId: dto.patientId, userId: ctx.userId, organizationId, hospitalId, reason: dto.reason, justification: dto.justification, expiresAt },
      });
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: 'EMERGENCY_ACCESS', resourceType: 'EmergencyAccessSession', resourceId: s.id, sensitivity: 'ADMINISTRATIVE',
        summary: 'Emergency access to the record', details: { reason: dto.reason, expiresAt: expiresAt.toISOString() },
      });
      await this.audit.log(ctx, {
        action: 'EMERGENCY_ACCESS_GRANTED', resourceType: 'EmergencyAccessSession', resourceId: s.id, patientId: dto.patientId,
        metadata: { reason: dto.reason, flaggedForAbuse: flagged, sessionsLast24h: recent + 1 },
      }, tx);
      const admins = await tx.hospitalStaff.findMany({ where: { hospitalId, role: 'HOSPITAL_ADMIN', active: true }, select: { userId: true } });
      await this.notifications.notifyMany(admins.map((a) => a.userId), {
        kind: 'SECURITY', title: flagged ? 'Accès urgence — volume inhabituel' : 'Accès urgence à revoir',
        body: flagged ? 'Un professionnel a ouvert plusieurs accès d\'urgence en 24 h.' : 'Un accès d\'urgence a été ouvert et doit être revu.', link: '/audit',
      }, tx);
      const patientUser = await this.notifications.patientUserId(dto.patientId, tx);
      if (patientUser) await this.notifications.create({ userId: patientUser, kind: 'SECURITY', title: 'S7ETNA', body: 'Un accès d\'urgence à votre dossier a été effectué. Il est tracé et contrôlé.', link: '/profile/access' }, tx);
      return s;
    });
    this.timeline.notifyChanged(dto.patientId, 'EMERGENCY_ACCESS');
    return { session: { id: session.id, expiresAt: session.expiresAt, reason: session.reason }, summary: await this.buildSummary(dto.patientId) };
  }

  async summary(ctx: AuthContext, sessionId: string) {
    const s = await this.prisma.emergencyAccessSession.findUnique({ where: { id: sessionId } });
    if (!s || s.userId !== ctx.userId) throw notFound('SESSION_NOT_FOUND');
    if (s.expiresAt < new Date()) throw forbidden('EMERGENCY_SESSION_EXPIRED', 'Emergency access has expired');
    await this.audit.log(ctx, { action: 'EMERGENCY_SUMMARY_VIEWED', resourceType: 'EmergencyAccessSession', resourceId: s.id, patientId: s.patientId });
    return { session: { id: s.id, expiresAt: s.expiresAt, reason: s.reason }, summary: await this.buildSummary(s.patientId) };
  }

  /** Emergency-relevant data across all participating facilities, each item labelled with its verification status. */
  async buildSummary(patientId: string) {
    const [patient, allergies, conditions, meds, contacts, admission] = await Promise.all([
      this.prisma.patient.findUniqueOrThrow({ where: { id: patientId } }),
      this.prisma.allergy.findMany({ where: { patientId, status: 'ACTIVE' }, orderBy: { severity: 'desc' } }),
      this.prisma.condition.findMany({ where: { patientId, status: 'ACTIVE', emergencyRelevant: true }, orderBy: { severity: 'desc' } }),
      this.prisma.prescriptionItem.findMany({
        where: { status: 'ACTIVE', endDate: { gte: new Date() }, prescription: { patientId, status: 'ACTIVE' } },
        include: { medication: true },
      }),
      this.prisma.emergencyContact.findMany({ where: { patientId } }),
      this.prisma.hospitalAdmission.findFirst({ where: { patientId, status: 'ADMITTED' }, include: { department: true } }),
    ]);
    const hospital = admission ? await this.prisma.hospital.findUnique({ where: { id: admission.hospitalId }, select: { name: true, city: true } }) : null;
    return {
      patient: toIdentity(patient),
      bloodType: patient.bloodType
        ? { value: patient.bloodType, verification: patient.bloodTypeVerification, note: 'Documentary only — perform ABO/Rh grouping and crossmatch before any transfusion.' }
        : null,
      allergies: allergies.map((a) => ({ substance: a.substance, reaction: a.reaction, severity: a.severity, verification: a.verification })),
      allergiesDataNote: allergies.length ? null : 'No allergy documented in S7ETNA. Absence of data does not mean absence of allergy.',
      conditions: conditions.map((c) => ({ name: c.name, severity: c.severity, verification: c.verification, category: c.category })),
      currentMedications: meds.map((m) => ({ name: `${m.medication.name} ${m.medication.strength}`, dose: `${m.doseAmount.toString()} ${m.doseUnit}`, route: m.route, times: m.timesOfDay })),
      emergencyContacts: contacts.map((c) => ({ name: c.name, relationship: c.relationship, phone: c.phone })),
      currentAdmission: admission ? { hospital, department: admission.department.name, since: admission.admittedAt } : null,
    };
  }

  async reviewQueue(ctx: AuthContext) {
    const where = ctx.role === 'PLATFORM_ADMIN' ? {} : { organizationId: ctx.organizationId ?? '' };
    const rows = await this.prisma.emergencyAccessSession.findMany({ where, orderBy: { createdAt: 'desc' }, take: 50, include: { patient: { select: { medicalId: true } } } });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => [r.userId, r.reviewedById].filter(Boolean) as string[]) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    return rows.map((r) => ({
      id: r.id, medicalId: r.patient.medicalId, professional: um.get(r.userId) ?? '—', reason: r.reason, justification: r.justification,
      createdAt: r.createdAt, expiresAt: r.expiresAt, reviewOutcome: r.reviewOutcome, reviewedBy: r.reviewedById ? um.get(r.reviewedById) : null, reviewedAt: r.reviewedAt,
    }));
  }

  async review(ctx: AuthContext, id: string, outcome: string) {
    const s = await this.prisma.emergencyAccessSession.findUnique({ where: { id } });
    if (!s || (ctx.role !== 'PLATFORM_ADMIN' && s.organizationId !== ctx.organizationId)) throw notFound('SESSION_NOT_FOUND');
    if (s.userId === ctx.userId) throw forbidden('SELF_REVIEW', 'You cannot review your own emergency access');
    await this.prisma.emergencyAccessSession.update({ where: { id }, data: { reviewOutcome: outcome, reviewedAt: new Date(), reviewedById: ctx.userId } });
    await this.audit.log(ctx, { action: 'EMERGENCY_ACCESS_REVIEWED', resourceType: 'EmergencyAccessSession', resourceId: id, patientId: s.patientId, metadata: { outcome } });
    return { ok: true };
  }
}

@ApiTags('emergency-access')
@ApiBearerAuth()
@Controller('emergency-access')
export class EmergencyController {
  constructor(private readonly svc: EmergencyService) {}

  @Post()
  @RequirePermissions(PERMISSIONS.EMERGENCY_ACCESS)
  request(@Ctx() c: AuthContext, @Body() dto: EmergencyRequestDto, @Headers('x-reauth-token') reauth?: string) {
    return this.svc.request(c, dto, reauth);
  }

  @Get('review') @RequirePermissions(PERMISSIONS.AUDIT_READ) queue(@Ctx() c: AuthContext) { return this.svc.reviewQueue(c); }

  @Post(':id/review') @HttpCode(200) @RequirePermissions(PERMISSIONS.AUDIT_READ)
  review(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDto) { return this.svc.review(c, id, dto.outcome); }

  @Get(':id/summary') @RequirePermissions(PERMISSIONS.EMERGENCY_ACCESS)
  summary(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.summary(c, id); }
}
