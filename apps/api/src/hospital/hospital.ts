import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Prisma, Role } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { moroccoDayBounds, moroccoLocalToUtc, moroccoYmd } from '@s7etna/shared-utilities';
import { PASSWORD_POLICY } from '@s7etna/validation';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Matches, Max, MaxLength, Min } from 'class-validator';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { hashPassword } from '../common/crypto';
import { NotificationsService } from '../notifications/notifications';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/* ───────────────────────── DTOs ───────────────────────── */

class DepartmentDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 100) name: string;
  @ApiProperty() @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value)) @Matches(/^[A-Z0-9_-]{2,12}$/) code: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(20) floor?: string;
}
class RoomDto {
  @ApiProperty() @IsUUID() departmentId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(1, 12) number: string;
  @ApiProperty() @Type(() => Number) @IsInt() @Min(1) @Max(8) beds: number;
}
class BedStatusDto {
  @ApiProperty({ enum: ['AVAILABLE', 'CLEANING', 'OUT_OF_SERVICE'] }) @IsIn(['AVAILABLE', 'CLEANING', 'OUT_OF_SERVICE']) status: 'AVAILABLE' | 'CLEANING' | 'OUT_OF_SERVICE';
}
class AdmitDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @IsUUID() departmentId: string;
  @ApiProperty() @IsUUID() bedId: string;
  @ApiProperty() @IsUUID() attendingId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 500) reason: string;
}
class DischargeSummaryDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 4000) treatmentSummary: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 4000) recommendations: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) followUp?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(1000) dietaryInstructions?: string;
}
class AppointmentDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiProperty() @IsUUID() practitionerId: string;
  @ApiProperty() @IsDateString() startsAt: string;
  @ApiPropertyOptional() @IsOptional() @Type(() => Number) @IsInt() @Min(5) @Max(240) durationMin?: number;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 300) reason: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() hospitalId?: string;
}
class RescheduleDto {
  @ApiProperty() @IsDateString() startsAt: string;
}
class CancelDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 300) reason: string;
}
class StaffDto {
  @ApiProperty() @IsEmail() email: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 120) displayName: string;
  @ApiProperty({ enum: ['DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'HOSPITAL_ADMIN'] })
  @IsIn(['DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'HOSPITAL_ADMIN']) role: Role;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) title?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) specialty?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() emergencyCapable?: boolean;
  @ApiProperty() @Matches(PASSWORD_POLICY.pattern, { message: PASSWORD_POLICY.description }) temporaryPassword: string;
}
class StaffUpdateDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() active?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsUUID() departmentId?: string;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() emergencyCapable?: boolean;
}

/* ───────────────────────── Service ───────────────────────── */

@Injectable()
export class HospitalService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly notifications: NotificationsService,
  ) {}

  async current(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    return this.prisma.hospital.findUnique({ where: { id: hospitalId }, include: { organization: true, departments: { where: { active: true }, orderBy: { name: 'asc' } } } });
  }

  async departments(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    const deps = await this.prisma.department.findMany({
      where: { hospitalId },
      include: { _count: { select: { staff: true } }, rooms: { include: { beds: true } } },
      orderBy: { name: 'asc' },
    });
    const heads = await this.prisma.user.findMany({ where: { id: { in: deps.map((d) => d.headUserId).filter(Boolean) as string[] } }, select: { id: true, displayName: true } });
    const hm = new Map(heads.map((h) => [h.id, h.displayName]));
    return deps.map((d) => {
      const beds = d.rooms.flatMap((r) => r.beds);
      return {
        id: d.id, name: d.name, code: d.code, floor: d.floor, active: d.active, staffCount: d._count.staff, beds: beds.length,
        available: beds.filter((b) => b.status === 'AVAILABLE').length, head: d.headUserId ? hm.get(d.headUserId) ?? null : null, phoneExt: d.phoneExt, description: d.description,
      };
    });
  }

  async createDepartment(ctx: AuthContext, dto: DepartmentDto) {
    const { hospitalId } = requireTenant(ctx);
    const d = await this.prisma.department.create({ data: { hospitalId, ...dto } });
    await this.audit.log(ctx, { action: 'DEPARTMENT_CREATED', resourceType: 'Department', resourceId: d.id });
    return d;
  }

  async createRoom(ctx: AuthContext, dto: RoomDto) {
    const { hospitalId } = requireTenant(ctx);
    const dep = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
    if (!dep || dep.hospitalId !== hospitalId) throw notFound('DEPARTMENT_NOT_FOUND');
    const room = await this.prisma.room.create({
      data: { hospitalId, departmentId: dep.id, number: dto.number, beds: { create: Array.from({ length: dto.beds }, (_, i) => ({ label: String.fromCharCode(65 + i) })) } },
      include: { beds: true },
    });
    await this.audit.log(ctx, { action: 'ROOM_CREATED', resourceType: 'Room', resourceId: room.id });
    return room;
  }

  /** Bed board: occupancy without clinical detail (patient name only for occupied beds). */
  async beds(ctx: AuthContext, departmentId?: string) {
    const { hospitalId } = requireTenant(ctx);
    const rooms = await this.prisma.room.findMany({
      where: { hospitalId, ...(departmentId ? { departmentId } : {}) },
      include: {
        department: { select: { id: true, name: true } },
        beds: { orderBy: { label: 'asc' }, include: { assignments: { where: { endAt: null }, include: { admission: { include: { patient: { select: { id: true, firstName: true, lastName: true, medicalId: true } } } } } } } },
      },
      orderBy: { number: 'asc' },
    });
    return rooms.map((r) => ({
      id: r.id, number: r.number, department: r.department,
      beds: r.beds.map((b) => ({ id: b.id, label: b.label, status: b.status, version: b.version, occupant: b.assignments[0]?.admission.patient ?? null, admissionId: b.assignments[0]?.admissionId ?? null })),
    }));
  }

  async setBedStatus(ctx: AuthContext, bedId: string, dto: BedStatusDto) {
    const { hospitalId } = requireTenant(ctx);
    const bed = await this.prisma.bed.findUnique({ where: { id: bedId }, include: { room: true } });
    if (!bed || bed.room.hospitalId !== hospitalId) throw notFound('BED_NOT_FOUND');
    if (bed.status === 'OCCUPIED') throw conflict('BED_OCCUPIED', 'Discharge or transfer the patient first');
    await this.prisma.bed.update({ where: { id: bedId }, data: { status: dto.status, version: { increment: 1 } } });
    await this.audit.log(ctx, { action: 'BED_STATUS_CHANGED', resourceType: 'Bed', resourceId: bedId, metadata: { to: dto.status } });
    return { ok: true };
  }

  async admissions(ctx: AuthContext, status = 'ADMITTED') {
    const { hospitalId } = requireTenant(ctx);
    const clinical = ctx.permissions.includes(PERMISSIONS.PATIENT_READ_CLINICAL);
    const rows = await this.prisma.hospitalAdmission.findMany({
      where: { hospitalId, status: status as 'ADMITTED' | 'DISCHARGED' },
      include: {
        patient: { select: { id: true, medicalId: true, firstName: true, lastName: true, dateOfBirth: true, sex: true } },
        department: { select: { name: true } },
        beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } },
        discharge: { select: { id: true } },
      },
      orderBy: { admittedAt: 'desc' },
      take: 100,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.attendingId) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    return rows.map((r) => ({
      id: r.id, status: r.status, admittedAt: r.admittedAt, dischargedAt: r.dischargedAt, patient: r.patient, department: r.department.name,
      bed: r.beds[0] ? `${r.beds[0].bed.room.number}-${r.beds[0].bed.label}` : null, attending: um.get(r.attendingId) ?? '—', attendingId: r.attendingId,
      reason: clinical ? r.reason : null, hasDischargeSummary: !!r.discharge,
    }));
  }

  async admit(ctx: AuthContext, dto: AdmitDto) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    await this.policy.assert(ctx, dto.patientId, 'ADMINISTRATIVE');
    const [dep, attending, bed] = await Promise.all([
      this.prisma.department.findUnique({ where: { id: dto.departmentId } }),
      this.prisma.hospitalStaff.findFirst({ where: { userId: dto.attendingId, hospitalId, role: 'DOCTOR', active: true } }),
      this.prisma.bed.findUnique({ where: { id: dto.bedId }, include: { room: true } }),
    ]);
    if (!dep || dep.hospitalId !== hospitalId) throw notFound('DEPARTMENT_NOT_FOUND');
    if (!attending) throw badRequest('ATTENDING_INVALID', 'The attending physician must be an active doctor of this facility');
    if (!bed || bed.room.hospitalId !== hospitalId || bed.room.departmentId !== dep.id) throw badRequest('BED_INVALID', 'Bed does not belong to this department');
    if (bed.status !== 'AVAILABLE') throw conflict('BED_UNAVAILABLE', 'This bed is not available');

    const adm = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.bed.updateMany({ where: { id: bed.id, status: 'AVAILABLE', version: bed.version }, data: { status: 'OCCUPIED', version: { increment: 1 } } });
      if (claimed.count !== 1) throw conflict('BED_UNAVAILABLE', 'This bed was just assigned to someone else');
      const existing = await tx.hospitalAdmission.findFirst({ where: { patientId: dto.patientId, hospitalId, status: 'ADMITTED' } });
      if (existing) throw conflict('ALREADY_ADMITTED', 'The patient is already admitted in this facility');
      const a = await tx.hospitalAdmission.create({
        data: { patientId: dto.patientId, organizationId, hospitalId, departmentId: dep.id, attendingId: dto.attendingId, admittedById: ctx.userId, reason: dto.reason },
      });
      await tx.patientBedAssignment.create({ data: { admissionId: a.id, bedId: bed.id } });
      await tx.encounter.create({ data: { patientId: dto.patientId, organizationId, hospitalId, departmentId: dep.id, practitionerId: dto.attendingId, type: 'INPATIENT', chiefComplaint: dto.reason } });
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: 'ADMITTED', resourceType: 'HospitalAdmission', resourceId: a.id, sensitivity: 'ADMINISTRATIVE',
        summary: `Admitted — ${dep.name}, ${bed.room.number}-${bed.label}`, details: { department: dep.name, bed: `${bed.room.number}-${bed.label}` },
      });
      await this.audit.log(ctx, { action: 'PATIENT_ADMITTED', resourceType: 'HospitalAdmission', resourceId: a.id, patientId: dto.patientId }, tx);
      await this.notifications.create({ userId: dto.attendingId, kind: 'CARE_TEAM_UPDATE', title: 'Nouvelle admission', body: `Un patient vous a été assigné en ${dep.name}.`, link: `/patients/${dto.patientId}`, patientId: dto.patientId }, tx);
      return a;
    });
    this.timeline.notifyChanged(dto.patientId, 'ADMITTED');
    return adm;
  }

  async writeDischargeSummary(ctx: AuthContext, admissionId: string, dto: DischargeSummaryDto) {
    const adm = await this.prisma.hospitalAdmission.findUnique({ where: { id: admissionId } });
    if (!adm || adm.hospitalId !== ctx.hospitalId) throw notFound('ADMISSION_NOT_FOUND');
    await this.policy.assert(ctx, adm.patientId, 'CLINICAL');
    if (adm.status !== 'ADMITTED') throw conflict('NOT_ADMITTED', 'Admission is not active');
    const s = await this.prisma.dischargeSummary.upsert({
      where: { admissionId },
      create: { admissionId, authorId: ctx.userId, ...dto },
      update: { authorId: ctx.userId, ...dto },
    });
    await this.audit.log(ctx, { action: 'DISCHARGE_SUMMARY_WRITTEN', resourceType: 'DischargeSummary', resourceId: s.id, patientId: adm.patientId });
    return s;
  }

  async discharge(ctx: AuthContext, admissionId: string) {
    const adm = await this.prisma.hospitalAdmission.findUnique({ where: { id: admissionId }, include: { discharge: true, beds: { where: { endAt: null } }, department: true } });
    if (!adm || adm.hospitalId !== ctx.hospitalId) throw notFound('ADMISSION_NOT_FOUND');
    if (adm.status !== 'ADMITTED') throw conflict('NOT_ADMITTED', 'Admission is not active');
    if (!adm.discharge) throw conflict('DISCHARGE_SUMMARY_REQUIRED', 'The physician must write the discharge summary first');
    await this.prisma.$transaction(async (tx) => {
      await tx.hospitalAdmission.update({ where: { id: admissionId }, data: { status: 'DISCHARGED', dischargedAt: new Date(), dischargedById: ctx.userId } });
      for (const b of adm.beds) {
        await tx.patientBedAssignment.update({ where: { id: b.id }, data: { endAt: new Date() } });
        await tx.bed.update({ where: { id: b.bedId }, data: { status: 'CLEANING', version: { increment: 1 } } });
      }
      await tx.encounter.updateMany({ where: { patientId: adm.patientId, hospitalId: adm.hospitalId, type: 'INPATIENT', status: 'IN_PROGRESS' }, data: { status: 'COMPLETED', completedAt: new Date() } });
      await this.timeline.record(tx, ctx, {
        patientId: adm.patientId, type: 'DISCHARGED', resourceType: 'HospitalAdmission', resourceId: admissionId, sensitivity: 'ADMINISTRATIVE',
        summary: `Discharged — ${adm.department.name}`, details: { dischargeSummaryId: adm.discharge!.id },
      });
      await this.audit.log(ctx, { action: 'PATIENT_DISCHARGED', resourceType: 'HospitalAdmission', resourceId: admissionId, patientId: adm.patientId }, tx);
      const patientUser = await this.notifications.patientUserId(adm.patientId, tx);
      if (patientUser) await this.notifications.create({ userId: patientUser, kind: 'DISCHARGE', title: 'S7ETNA', body: 'Votre résumé de sortie est disponible dans votre dossier.', link: '/record', patientId: adm.patientId }, tx);
    });
    this.timeline.notifyChanged(adm.patientId, 'DISCHARGED');
    return { ok: true };
  }

  async patientAdmissions(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'ADMINISTRATIVE');
    const clinical = access.level === 'CLINICAL' || access.level === 'SELF';
    const rows = await this.prisma.hospitalAdmission.findMany({
      where: { patientId, ...this.policy.orgFilter(access) },
      include: { department: true, discharge: true, beds: { include: { bed: { include: { room: true } } } } },
      orderBy: { admittedAt: 'desc' },
    });
    const hospitals = await this.prisma.hospital.findMany({ where: { id: { in: rows.map((r) => r.hospitalId) } }, select: { id: true, name: true, city: true } });
    const hm = new Map(hospitals.map((h) => [h.id, h]));
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.attendingId) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'admissions' } });
    return rows.map((r) => ({
      id: r.id, status: r.status, admittedAt: r.admittedAt, dischargedAt: r.dischargedAt, hospital: hm.get(r.hospitalId), department: r.department.name,
      attending: um.get(r.attendingId), bed: r.beds[0] ? `${r.beds[0].bed.room.number}-${r.beds[0].bed.label}` : null,
      reason: clinical ? r.reason : null,
      discharge: clinical && r.discharge ? r.discharge : null,
    }));
  }

  /* ---- Appointments ---- */

  async appointments(ctx: AuthContext, date?: string, practitionerId?: string) {
    const { hospitalId } = requireTenant(ctx);
    const ref = date ? new Date(`${date}T12:00:00Z`) : new Date();
    const { start, end } = moroccoDayBounds(ref);
    const mine = ctx.role === 'DOCTOR' && !practitionerId ? ctx.userId : practitionerId;
    const rows = await this.prisma.appointment.findMany({
      where: { hospitalId, startsAt: { gte: start, lt: end }, ...(mine ? { practitionerId: mine } : {}) },
      include: { patient: { select: { id: true, medicalId: true, firstName: true, lastName: true, dateOfBirth: true } } },
      orderBy: { startsAt: 'asc' },
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.practitionerId) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    return rows.map((r) => ({ ...r, practitionerName: um.get(r.practitionerId) ?? '—' }));
  }

  async practitioners(ctx: AuthContext, hospitalId?: string) {
    const hid = hospitalId ?? ctx.hospitalId;
    if (!hid) throw badRequest('HOSPITAL_REQUIRED', 'hospitalId is required');
    const staff = await this.prisma.hospitalStaff.findMany({
      where: { hospitalId: hid, role: 'DOCTOR', active: true },
      include: { user: { select: { id: true, displayName: true, practitioner: { select: { specialty: true } } } }, department: { select: { id: true, name: true } } },
    });
    return staff.map((s) => ({ id: s.user.id, displayName: s.user.displayName, specialty: s.user.practitioner?.specialty ?? null, department: s.department }));
  }

  /** 20-minute slots, 09:00–17:00 Mon–Fri (Morocco time), minus booked appointments. */
  async slots(practitionerId: string, hospitalId: string, date: string) {
    const ymd = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : moroccoYmd(new Date());
    const day = new Date(`${ymd}T12:00:00Z`).getUTCDay();
    if (day === 0 || day === 6) return [];
    const { start, end } = moroccoDayBounds(new Date(`${ymd}T12:00:00Z`));
    const booked = await this.prisma.appointment.findMany({ where: { practitionerId, startsAt: { gte: start, lt: end }, status: { in: ['BOOKED', 'CHECKED_IN'] } } });
    const out: string[] = [];
    for (let m = 9 * 60; m < 17 * 60; m += 20) {
      const at = moroccoLocalToUtc(ymd, `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`);
      if (at.getTime() < Date.now()) continue;
      const clash = booked.some((b) => Math.abs(b.startsAt.getTime() - at.getTime()) < b.durationMin * 60000);
      if (!clash) out.push(at.toISOString());
    }
    void hospitalId;
    return out;
  }

  async book(ctx: AuthContext, dto: AppointmentDto) {
    const hospitalId = ctx.role === 'PATIENT' ? dto.hospitalId : ctx.hospitalId;
    if (!hospitalId) throw badRequest('HOSPITAL_REQUIRED', 'hospitalId is required');
    if (ctx.role === 'PATIENT' && dto.patientId !== ctx.patientId) throw forbidden('NOT_OWN_RECORD');
    const hospital = await this.prisma.hospital.findUnique({ where: { id: hospitalId } });
    if (!hospital) throw notFound('HOSPITAL_NOT_FOUND');
    if (ctx.role !== 'PATIENT') await this.policy.assert(ctx, dto.patientId, 'ADMINISTRATIVE');
    const doc = await this.prisma.hospitalStaff.findFirst({ where: { userId: dto.practitionerId, hospitalId, role: 'DOCTOR', active: true } });
    if (!doc) throw badRequest('PRACTITIONER_INVALID', 'Unknown practitioner for this facility');
    const startsAt = new Date(dto.startsAt);
    if (startsAt.getTime() < Date.now() - 5 * 60000) throw badRequest('PAST_SLOT', 'Cannot book in the past');
    const duration = dto.durationMin ?? 20;
    const appt = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${dto.practitionerId}))`;
      const clash = await tx.appointment.findFirst({
        where: {
          practitionerId: dto.practitionerId, status: { in: ['BOOKED', 'CHECKED_IN'] },
          startsAt: { lt: new Date(startsAt.getTime() + duration * 60000), gt: new Date(startsAt.getTime() - 240 * 60000) },
        },
      });
      if (clash && clash.startsAt.getTime() + clash.durationMin * 60000 > startsAt.getTime()) throw conflict('SLOT_TAKEN', 'This time slot is no longer available');
      const a = await tx.appointment.create({
        data: { patientId: dto.patientId, organizationId: hospital.organizationId, hospitalId, departmentId: doc.departmentId, practitionerId: dto.practitionerId, startsAt, durationMin: duration, reason: dto.reason, bookedById: ctx.userId },
      });
      await tx.careRelationship.upsert({
        where: { patientId_organizationId: { patientId: dto.patientId, organizationId: hospital.organizationId } },
        create: { patientId: dto.patientId, organizationId: hospital.organizationId, reason: 'APPOINTMENT', establishedById: ctx.userId },
        update: {},
      });
      await this.timeline.record(tx, ctx, {
        patientId: dto.patientId, type: 'APPOINTMENT_BOOKED', resourceType: 'Appointment', resourceId: a.id, sensitivity: 'ADMINISTRATIVE',
        organizationId: hospital.organizationId, hospitalId, summary: 'Appointment booked', details: { startsAt: a.startsAt.toISOString() },
      });
      await this.audit.log(ctx, { action: 'APPOINTMENT_BOOKED', resourceType: 'Appointment', resourceId: a.id, patientId: dto.patientId }, tx);
      const patientUser = await this.notifications.patientUserId(dto.patientId, tx);
      if (patientUser && patientUser !== ctx.userId) await this.notifications.create({ userId: patientUser, kind: 'APPOINTMENT_CHANGED', title: 'S7ETNA', body: 'Un rendez-vous a été ajouté à votre agenda.', link: '/appointments' }, tx);
      return a;
    });
    this.timeline.notifyChanged(dto.patientId, 'APPOINTMENT_BOOKED');
    return appt;
  }

  private async loadAppointment(ctx: AuthContext, id: string) {
    const a = await this.prisma.appointment.findUnique({ where: { id } });
    if (!a) throw notFound('APPOINTMENT_NOT_FOUND');
    if (ctx.role === 'PATIENT') {
      if (a.patientId !== ctx.patientId) throw notFound('APPOINTMENT_NOT_FOUND');
    } else if (a.hospitalId !== ctx.hospitalId) throw notFound('APPOINTMENT_NOT_FOUND');
    return a;
  }

  async checkIn(ctx: AuthContext, id: string) {
    const a = await this.loadAppointment(ctx, id);
    if (a.status !== 'BOOKED') throw conflict('INVALID_TRANSITION', 'Only booked appointments can be checked in');
    await this.prisma.$transaction(async (tx) => {
      await tx.appointment.update({ where: { id }, data: { status: 'CHECKED_IN', checkedInAt: new Date() } });
      await this.timeline.record(tx, ctx, { patientId: a.patientId, type: 'CHECKED_IN', resourceType: 'Appointment', resourceId: id, sensitivity: 'ADMINISTRATIVE', summary: 'Checked in' });
      await this.audit.log(ctx, { action: 'APPOINTMENT_CHECKED_IN', resourceType: 'Appointment', resourceId: id, patientId: a.patientId }, tx);
      await this.notifications.create({ userId: a.practitionerId, kind: 'APPOINTMENT_CHANGED', title: 'Patient arrivé', body: 'Un patient de votre agenda est arrivé.', link: `/patients/${a.patientId}` }, tx);
    });
    this.timeline.notifyChanged(a.patientId, 'CHECKED_IN');
    return { ok: true };
  }

  async cancel(ctx: AuthContext, id: string, reason: string) {
    const a = await this.loadAppointment(ctx, id);
    if (!['BOOKED', 'CHECKED_IN'].includes(a.status)) throw conflict('INVALID_TRANSITION', 'Appointment cannot be cancelled');
    await this.prisma.appointment.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason } });
    await this.audit.log(ctx, { action: 'APPOINTMENT_CANCELLED', resourceType: 'Appointment', resourceId: id, patientId: a.patientId });
    const patientUser = await this.notifications.patientUserId(a.patientId);
    if (patientUser && patientUser !== ctx.userId) await this.notifications.create({ userId: patientUser, kind: 'APPOINTMENT_CHANGED', title: 'S7ETNA', body: 'Un de vos rendez-vous a été annulé.', link: '/appointments' });
    return { ok: true };
  }

  async reschedule(ctx: AuthContext, id: string, startsAt: string) {
    const a = await this.loadAppointment(ctx, id);
    if (a.status !== 'BOOKED') throw conflict('INVALID_TRANSITION', 'Only booked appointments can be rescheduled');
    // Book the new slot first so a failed booking never leaves the patient without an appointment.
    const fresh = await this.book(ctx, { patientId: a.patientId, practitionerId: a.practitionerId, startsAt, durationMin: a.durationMin, reason: a.reason, hospitalId: a.hospitalId });
    await this.prisma.appointment.update({ where: { id }, data: { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: 'RESCHEDULED' } });
    await this.audit.log(ctx, { action: 'APPOINTMENT_RESCHEDULED', resourceType: 'Appointment', resourceId: id, patientId: a.patientId, metadata: { newAppointmentId: fresh.id } });
    return fresh;
  }

  /* ---- Staff ---- */

  async staff(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    const rows = await this.prisma.hospitalStaff.findMany({
      where: { hospitalId },
      include: { user: { select: { id: true, email: true, displayName: true, lastLoginAt: true, status: true } }, department: { select: { id: true, name: true } } },
      orderBy: [{ role: 'asc' }, { user: { displayName: 'asc' } }],
    });
    return rows;
  }

  async createStaff(ctx: AuthContext, dto: StaffDto) {
    const { hospitalId } = requireTenant(ctx);
    if (dto.departmentId) {
      const dep = await this.prisma.department.findUnique({ where: { id: dto.departmentId } });
      if (!dep || dep.hospitalId !== hospitalId) throw notFound('DEPARTMENT_NOT_FOUND');
    }
    const email = dto.email.toLowerCase();
    const m = await this.prisma.$transaction(async (tx) => {
      let user = await tx.user.findUnique({ where: { email } });
      if (!user) user = await tx.user.create({ data: { email, displayName: dto.displayName, passwordHash: await hashPassword(dto.temporaryPassword) } });
      await tx.userRole.upsert({ where: { userId_role: { userId: user.id, role: dto.role } }, create: { userId: user.id, role: dto.role, grantedBy: ctx.userId }, update: {} });
      if (dto.role === 'DOCTOR' || dto.role === 'NURSE') {
        await tx.practitioner.upsert({ where: { userId: user.id }, create: { userId: user.id, specialty: dto.specialty }, update: { specialty: dto.specialty ?? undefined } });
      }
      const membership = await tx.hospitalStaff.create({
        data: { userId: user.id, hospitalId, departmentId: dto.departmentId, role: dto.role, title: dto.title, emergencyCapable: !!dto.emergencyCapable },
      });
      await this.audit.log(ctx, { action: 'STAFF_MEMBER_ADDED', resourceType: 'HospitalStaff', resourceId: membership.id, metadata: { role: dto.role } }, tx);
      await this.audit.log(ctx, { action: 'PERMISSIONS_CHANGED', resourceType: 'User', resourceId: user.id, metadata: { grantedRole: dto.role } }, tx);
      return membership;
    });
    return m;
  }

  async updateStaff(ctx: AuthContext, membershipId: string, dto: StaffUpdateDto) {
    const { hospitalId } = requireTenant(ctx);
    const m = await this.prisma.hospitalStaff.findUnique({ where: { id: membershipId } });
    if (!m || m.hospitalId !== hospitalId) throw notFound('STAFF_NOT_FOUND');
    if (m.userId === ctx.userId && dto.active === false) throw badRequest('SELF_DEACTIVATION', 'You cannot deactivate your own membership');
    const updated = await this.prisma.hospitalStaff.update({ where: { id: membershipId }, data: dto as Prisma.HospitalStaffUpdateInput });
    if (dto.active === false) await this.prisma.refreshToken.updateMany({ where: { membershipId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log(ctx, { action: 'PERMISSIONS_CHANGED', resourceType: 'HospitalStaff', resourceId: membershipId, metadata: dto as Record<string, unknown> });
    return updated;
  }

  /* ---- Dashboard (aggregates only — no clinical detail) ---- */

  async dashboard(ctx: AuthContext) {
    if (ctx.role === 'PLATFORM_ADMIN') {
      const [orgs, hospitals, patients, users] = await Promise.all([
        this.prisma.organization.groupBy({ by: ['status'], _count: true }),
        this.prisma.hospital.count(),
        this.prisma.patient.count({ where: { status: 'ACTIVE' } }),
        this.prisma.user.count({ where: { status: 'ACTIVE' } }),
      ]);
      return { role: ctx.role, platform: { organizations: orgs, hospitals, patients, users } };
    }
    const { hospitalId } = requireTenant(ctx);
    const { start, end } = moroccoDayBounds();
    const soon = new Date(Date.now() + 2 * 3600000);
    const [appointmentsToday, admissions, bedGroups, pendingLabs, dosesDue, myAppointments, myInpatients] = await Promise.all([
      this.prisma.appointment.count({ where: { hospitalId, startsAt: { gte: start, lt: end }, status: { not: 'CANCELLED' } } }),
      this.prisma.hospitalAdmission.count({ where: { hospitalId, status: 'ADMITTED' } }),
      this.prisma.bed.groupBy({ by: ['status'], where: { room: { hospitalId } }, _count: true }),
      this.prisma.laboratoryOrder.count({ where: { hospitalId, status: { in: ['REQUESTED', 'RECEIVED', 'IN_PROGRESS', 'RESULTED'] } } }),
      this.prisma.medicationScheduledDose.count({
        where: { hospitalId, status: 'SCHEDULED', scheduledAt: { lte: soon, gte: new Date(Date.now() - 12 * 3600000) }, patient: { admissions: { some: { hospitalId, status: 'ADMITTED' } } } },
      }),
      ctx.role === 'DOCTOR' ? this.prisma.appointment.count({ where: { practitionerId: ctx.userId, startsAt: { gte: start, lt: end }, status: { in: ['BOOKED', 'CHECKED_IN'] } } }) : Promise.resolve(0),
      ctx.role === 'DOCTOR' ? this.prisma.hospitalAdmission.count({ where: { attendingId: ctx.userId, status: 'ADMITTED' } }) : Promise.resolve(0),
    ]);
    const beds = Object.fromEntries(bedGroups.map((g) => [g.status, g._count]));
    const activity = await this.prisma.auditLog.groupBy({
      by: ['action'],
      where: { hospitalId, occurredAt: { gte: start } },
      _count: true,
      orderBy: { _count: { action: 'desc' } },
      take: 6,
    });
    return {
      role: ctx.role,
      appointmentsToday,
      currentAdmissions: admissions,
      beds: { available: beds.AVAILABLE ?? 0, occupied: beds.OCCUPIED ?? 0, cleaning: beds.CLEANING ?? 0, outOfService: beds.OUT_OF_SERVICE ?? 0 },
      pendingLabs,
      dosesDue,
      myAppointments,
      myInpatients,
      activityToday: activity.map((a) => ({ action: a.action, count: a._count })),
    };
  }
}

/* ───────────────────────── Controllers ───────────────────────── */

@ApiTags('hospitals')
@ApiBearerAuth()
@Controller()
export class HospitalController {
  constructor(private readonly svc: HospitalService) {}

  @Get('hospitals/current') current(@Ctx() c: AuthContext) { return this.svc.current(c); }
  @Get('dashboard') dashboard(@Ctx() c: AuthContext) { return this.svc.dashboard(c); }

  @Get('departments') departments(@Ctx() c: AuthContext) { return this.svc.departments(c); }
  @Post('departments') @RequirePermissions(PERMISSIONS.DEPARTMENT_MANAGE) createDepartment(@Ctx() c: AuthContext, @Body() dto: DepartmentDto) { return this.svc.createDepartment(c, dto); }
  @Post('rooms') @RequirePermissions(PERMISSIONS.BED_MANAGE) createRoom(@Ctx() c: AuthContext, @Body() dto: RoomDto) { return this.svc.createRoom(c, dto); }

  @Get('beds') beds(@Ctx() c: AuthContext, @Query('departmentId') departmentId?: string) { return this.svc.beds(c, departmentId); }
  @Post('beds/:id/status') @HttpCode(200) setBed(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: BedStatusDto) {
    if (!c.permissions.includes(PERMISSIONS.BED_MANAGE) && !c.permissions.includes(PERMISSIONS.ADMISSION_MANAGE)) throw forbidden('PERMISSION_DENIED');
    return this.svc.setBedStatus(c, id, dto);
  }

  @Get('admissions') admissions(@Ctx() c: AuthContext, @Query('status') status?: string) {
    if (!c.organizationId) throw forbidden('NO_FACILITY_CONTEXT');
    return this.svc.admissions(c, status === 'DISCHARGED' ? 'DISCHARGED' : 'ADMITTED');
  }
  @Post('admissions') @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE) admit(@Ctx() c: AuthContext, @Body() dto: AdmitDto) { return this.svc.admit(c, dto); }
  @Post('admissions/:id/discharge-summary') @RequirePermissions(PERMISSIONS.ENCOUNTER_CREATE)
  summary(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DischargeSummaryDto) { return this.svc.writeDischargeSummary(c, id, dto); }
  @Post('admissions/:id/discharge') @HttpCode(200) @RequirePermissions(PERMISSIONS.ADMISSION_MANAGE)
  discharge(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.discharge(c, id); }
  @Get('patients/:id/admissions') patientAdmissions(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.patientAdmissions(c, id); }

  @Get('appointments') appointments(@Ctx() c: AuthContext, @Query('date') date?: string, @Query('practitionerId') practitionerId?: string) { return this.svc.appointments(c, date, practitionerId); }
  @Get('practitioners') practitioners(@Ctx() c: AuthContext, @Query('hospitalId') hospitalId?: string) { return this.svc.practitioners(c, hospitalId); }
  @Get('appointments/slots') slots(@Ctx() c: AuthContext, @Query('practitionerId', ParseUUIDPipe) practitionerId: string, @Query('date') date: string, @Query('hospitalId') hospitalId?: string) {
    return this.svc.slots(practitionerId, hospitalId ?? c.hospitalId ?? '', date);
  }
  @Post('appointments') book(@Ctx() c: AuthContext, @Body() dto: AppointmentDto) {
    if (c.role !== 'PATIENT' && !c.permissions.includes(PERMISSIONS.APPOINTMENT_MANAGE)) throw forbidden('PERMISSION_DENIED');
    return this.svc.book(c, dto);
  }
  @Post('appointments/:id/check-in') @HttpCode(200) @RequirePermissions(PERMISSIONS.APPOINTMENT_MANAGE) checkIn(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.checkIn(c, id); }
  @Post('appointments/:id/cancel') @HttpCode(200) cancel(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelDto) {
    if (c.role !== 'PATIENT' && !c.permissions.includes(PERMISSIONS.APPOINTMENT_MANAGE)) throw forbidden('PERMISSION_DENIED');
    return this.svc.cancel(c, id, dto.reason);
  }
  @Post('appointments/:id/reschedule') reschedule(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RescheduleDto) {
    if (c.role !== 'PATIENT' && !c.permissions.includes(PERMISSIONS.APPOINTMENT_MANAGE)) throw forbidden('PERMISSION_DENIED');
    return this.svc.reschedule(c, id, dto.startsAt);
  }

  @Get('staff') @RequirePermissions(PERMISSIONS.STAFF_MANAGE) staff(@Ctx() c: AuthContext) { return this.svc.staff(c); }
  @Post('staff') @RequirePermissions(PERMISSIONS.STAFF_MANAGE) createStaff(@Ctx() c: AuthContext, @Body() dto: StaffDto) { return this.svc.createStaff(c, dto); }
  @Patch('staff/:id') @RequirePermissions(PERMISSIONS.STAFF_MANAGE) updateStaff(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StaffUpdateDto) { return this.svc.updateStaff(c, id, dto); }
}
