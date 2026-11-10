import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { HospitalStatus, HospitalType, OrgType, Prisma } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { PASSWORD_POLICY } from '@s7etna/validation';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEmail, IsIn, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateNested } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, Ctx, notFound, RequirePermissions } from '../common/common';
import { hashPassword } from '../common/crypto';
import { PrismaService } from '../prisma/prisma.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const upper = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value);
const phoneish = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/[\s.-]/g, '') : value);
const ORG_TYPES = ['PUBLIC_HOSPITAL_GROUP', 'UNIVERSITY_HOSPITAL', 'PRIVATE_CLINIC', 'LABORATORY'] as const;
export const HOSPITAL_TYPES = ['CHU', 'CHR', 'CHP', 'HOPITAL_PUBLIC', 'CLINIQUE_PRIVEE', 'CENTRE_SANTE'] as const;
export const HOSPITAL_STATUSES = ['ACTIVE', 'LIMITED', 'SUSPENDED', 'CLOSED'] as const;
/** Moroccan landline or mobile number, international or national form. */
const PHONE = /^(\+212|0)[5-7]\d{8}$/;
const CODE = /^[A-Z0-9-]{3,20}$/;

class OrgDto {
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 160) name: string;
  @ApiProperty({ enum: ORG_TYPES }) @IsIn(ORG_TYPES) type: OrgType;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 80) city: string;
}
class UpdateOrgDto {
  @ApiProperty({ description: 'updatedAt of the version being edited (optimistic concurrency)' }) @IsDateString() expectedUpdatedAt: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(3, 160) name?: string;
  @ApiPropertyOptional({ enum: ORG_TYPES }) @IsOptional() @IsIn(ORG_TYPES) type?: OrgType;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(2, 80) city?: string;
}

class InitialAdminDto {
  @ApiProperty() @Transform(trim) @IsEmail() @MaxLength(160) email: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 120) name: string;
  @ApiProperty() @Matches(PASSWORD_POLICY.pattern, { message: PASSWORD_POLICY.description }) temporaryPassword: string;
}

class CreateHospitalDto {
  @ApiProperty() @IsUUID() organizationId: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(3, 160) name: string;
  @ApiProperty({ description: 'Unique facility identifier, e.g. CHU-OUJ' }) @Transform(upper) @Matches(CODE, { message: 'code must be 3–20 characters among A–Z, 0–9 and "-"' }) code: string;
  @ApiProperty({ enum: HOSPITAL_TYPES }) @IsIn(HOSPITAL_TYPES) type: HospitalType;
  @ApiPropertyOptional({ enum: HOSPITAL_STATUSES }) @IsOptional() @IsIn(HOSPITAL_STATUSES) status?: HospitalStatus;
  @ApiProperty() @Transform(trim) @IsString() @Length(5, 240) address: string;
  @ApiProperty() @Transform(trim) @IsString() @Length(2, 80) city: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) region?: string;
  @ApiProperty() @Transform(phoneish) @Matches(PHONE, { message: 'phone must be a Moroccan number' }) phone: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsEmail() @MaxLength(160) email?: string;
  @ApiPropertyOptional({ type: InitialAdminDto, description: 'Optional first hospital administrator account' })
  @IsOptional() @ValidateNested() @Type(() => InitialAdminDto) initialAdmin?: InitialAdminDto;
}

class UpdateHospitalDto {
  @ApiProperty({ description: 'updatedAt of the version being edited (optimistic concurrency)' }) @IsDateString() expectedUpdatedAt: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() organizationId?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(3, 160) name?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(upper) @Matches(CODE, { message: 'code must be 3–20 characters among A–Z, 0–9 and "-"' }) code?: string;
  @ApiPropertyOptional({ enum: HOSPITAL_TYPES }) @IsOptional() @IsIn(HOSPITAL_TYPES) type?: HospitalType;
  @ApiPropertyOptional({ enum: HOSPITAL_STATUSES }) @IsOptional() @IsIn(HOSPITAL_STATUSES) status?: HospitalStatus;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(5, 240) address?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @Length(2, 80) city?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsString() @MaxLength(80) region?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(phoneish) @Matches(PHONE, { message: 'phone must be a Moroccan number' }) phone?: string;
  @ApiPropertyOptional() @IsOptional() @Transform(trim) @IsEmail() @MaxLength(160) email?: string;
}

class HospitalQuery {
  @IsOptional() @Transform(trim) @IsString() @MaxLength(80) q?: string;
  @IsOptional() @IsUUID() organizationId?: string;
  @IsOptional() @IsIn(HOSPITAL_STATUSES) status?: HospitalStatus;
}

class SuspendDto {
  @ApiProperty() @IsBoolean() suspended: boolean;
}

const EDITABLE = ['organizationId', 'name', 'code', 'type', 'status', 'address', 'city', 'region', 'phone', 'email'] as const;
type HospitalRow = Prisma.HospitalGetPayload<object>;

/** Platform administration: tenants and facilities only — no clinical data is reachable from here. */
@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  organizations() {
    return this.prisma.organization.findMany({ include: { hospitals: { select: { id: true, name: true, city: true, code: true, status: true } } }, orderBy: { name: 'asc' } });
  }

  private async assertNameFree(name: string, exceptId?: string) {
    const clash = await this.prisma.organization.findFirst({ where: { name: { equals: name, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) } });
    if (clash) throw conflict('ORG_NAME_TAKEN', 'An organization with this name already exists');
  }

  async createOrganization(ctx: AuthContext, dto: OrgDto) {
    await this.assertNameFree(dto.name);
    return this.prisma.$transaction(async (tx) => {
      const o = await tx.organization.create({ data: { name: dto.name, type: dto.type, city: dto.city } });
      await this.audit.log(ctx, { action: 'ORGANIZATION_CREATED', resourceType: 'Organization', resourceId: o.id, metadata: { type: o.type } }, tx);
      return { ...o, hospitals: [] };
    });
  }

  /** Name, type and city only: status changes go through the audited suspension endpoint. */
  async updateOrganization(ctx: AuthContext, id: string, dto: UpdateOrgDto) {
    const current = await this.prisma.organization.findUnique({ where: { id } });
    if (!current) throw notFound('ORG_NOT_FOUND', 'Organization not found');
    if (current.updatedAt.getTime() !== new Date(dto.expectedUpdatedAt).getTime()) throw conflict('STALE_VERSION', 'This organization was modified by someone else; reload before saving');
    const data: Record<string, unknown> = {};
    for (const k of ['name', 'type', 'city'] as const) if (dto[k] !== undefined && dto[k] !== current[k]) data[k] = dto[k];
    const changed = Object.keys(data);
    if (!changed.length) return current;
    if (typeof data.name === 'string') await this.assertNameFree(data.name, id);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.organization.updateMany({ where: { id, updatedAt: current.updatedAt }, data: data as Prisma.OrganizationUpdateManyMutationInput });
      if (r.count !== 1) throw conflict('STALE_VERSION', 'This organization was modified by someone else; reload before saving');
      await this.audit.log(ctx, { action: 'ORGANIZATION_UPDATED', resourceType: 'Organization', resourceId: id, metadata: { changed: changed.join(',') } }, tx);
    });
    return this.prisma.organization.findUniqueOrThrow({ where: { id }, include: { hospitals: { select: { id: true, name: true, city: true, code: true, status: true } } } });
  }

  async setSuspended(ctx: AuthContext, id: string, suspended: boolean) {
    const o = await this.prisma.organization.update({ where: { id }, data: { status: suspended ? 'SUSPENDED' : 'ACTIVE' } });
    await this.audit.log(ctx, { action: suspended ? 'ORGANIZATION_SUSPENDED' : 'ORGANIZATION_REACTIVATED', resourceType: 'Organization', resourceId: id });
    return o;
  }

  /* ───────── Hospitals ───────── */

  private view(h: HospitalRow) {
    return { id: h.id, organizationId: h.organizationId, name: h.name, code: h.code, type: h.type, status: h.status, address: h.address, city: h.city, region: h.region, phone: h.phone, email: h.email, createdAt: h.createdAt, updatedAt: h.updatedAt };
  }

  /** Facility directory with operational counts (no patient data). */
  async hospitals(q: HospitalQuery) {
    const where: Prisma.HospitalWhereInput = {
      ...(q.organizationId ? { organizationId: q.organizationId } : {}),
      ...(q.status ? { status: q.status } : {}),
      ...(q.q ? { OR: [{ name: { contains: q.q, mode: 'insensitive' } }, { code: { contains: q.q, mode: 'insensitive' } }, { city: { contains: q.q, mode: 'insensitive' } }] } : {}),
    };
    const [rows, beds] = await Promise.all([
      this.prisma.hospital.findMany({
        where,
        include: { organization: { select: { id: true, name: true, type: true, status: true } }, _count: { select: { departments: true, staff: { where: { active: true } } } } },
        orderBy: [{ organization: { name: 'asc' } }, { name: 'asc' }],
      }),
      this.prisma.$queryRaw<{ hospitalId: string; n: bigint }[]>`SELECT r."hospitalId", count(b.id)::bigint AS n FROM beds b JOIN rooms r ON r.id = b."roomId" GROUP BY r."hospitalId"`,
    ]);
    const bm = new Map(beds.map((b) => [b.hospitalId, Number(b.n)]));
    return rows.map((h) => ({ ...this.view(h), organization: h.organization, counts: { departments: h._count.departments, staff: h._count.staff, beds: bm.get(h.id) ?? 0 } }));
  }

  async hospital(id: string) {
    const h = await this.prisma.hospital.findUnique({ where: { id }, include: { organization: { select: { id: true, name: true, type: true, status: true } } } });
    if (!h) throw notFound('HOSPITAL_NOT_FOUND', 'Hospital not found');
    return { ...this.view(h), organization: h.organization };
  }

  async createHospital(ctx: AuthContext, dto: CreateHospitalDto) {
    const org = await this.prisma.organization.findUnique({ where: { id: dto.organizationId } });
    if (!org) throw notFound('ORG_NOT_FOUND', 'Organization not found');
    if (await this.prisma.hospital.findUnique({ where: { code: dto.code } })) throw conflict('HOSPITAL_CODE_TAKEN', 'This hospital identifier is already used');
    const email = dto.initialAdmin?.email.toLowerCase();
    // Never attach an existing account (a patient, or another facility's staff) as administrator.
    if (email && (await this.prisma.user.findUnique({ where: { email } }))) throw conflict('ADMIN_EMAIL_TAKEN', 'An account already uses this e-mail address');
    return this.prisma.$transaction(async (tx) => {
      const h = await tx.hospital.create({
        data: { organizationId: dto.organizationId, name: dto.name, code: dto.code, type: dto.type, status: dto.status ?? 'ACTIVE', address: dto.address, city: dto.city, region: dto.region, phone: dto.phone, email: dto.email?.toLowerCase() },
      });
      if (dto.initialAdmin && email) {
        const user = await tx.user.create({ data: { email, displayName: dto.initialAdmin.name, passwordHash: await hashPassword(dto.initialAdmin.temporaryPassword), roles: { create: { role: 'HOSPITAL_ADMIN', grantedBy: ctx.userId } } } });
        await tx.hospitalStaff.create({ data: { userId: user.id, hospitalId: h.id, role: 'HOSPITAL_ADMIN' } });
      }
      await this.audit.log(ctx, { action: 'HOSPITAL_REGISTERED', resourceType: 'Hospital', resourceId: h.id, metadata: { code: h.code, type: h.type, status: h.status, organizationId: h.organizationId, initialAdmin: !!dto.initialAdmin } }, tx);
      return this.view(h);
    });
  }

  /**
   * Edits a facility. Moving a hospital to another organisation is refused once it holds
   * activity, because records, care relationships and audit entries carry the organisation
   * they were created under; moving it would silently change who can see them.
   */
  async updateHospital(ctx: AuthContext, id: string, dto: UpdateHospitalDto) {
    const current = await this.prisma.hospital.findUnique({ where: { id } });
    if (!current) throw notFound('HOSPITAL_NOT_FOUND', 'Hospital not found');
    if (current.updatedAt.getTime() !== new Date(dto.expectedUpdatedAt).getTime()) {
      throw conflict('STALE_VERSION', 'This hospital was modified by someone else; reload before saving', { updatedAt: current.updatedAt });
    }
    const data: Record<string, unknown> = {};
    for (const k of EDITABLE) {
      const v = dto[k];
      if (v === undefined) continue;
      const next = k === 'email' && typeof v === 'string' ? v.toLowerCase() : v;
      if ((current as Record<string, unknown>)[k] !== next) data[k] = next;
    }
    const changed = Object.keys(data);
    if (!changed.length) return this.hospital(id);
    if (typeof data.code === 'string' && (await this.prisma.hospital.findFirst({ where: { code: data.code, id: { not: id } } }))) throw conflict('HOSPITAL_CODE_TAKEN', 'This hospital identifier is already used');
    if (typeof data.organizationId === 'string') {
      if (!(await this.prisma.organization.findUnique({ where: { id: data.organizationId } }))) throw notFound('ORG_NOT_FOUND', 'Organization not found');
      const [encounters, admissions, appointments, staff] = await Promise.all([
        this.prisma.encounter.count({ where: { hospitalId: id } }),
        this.prisma.hospitalAdmission.count({ where: { hospitalId: id } }),
        this.prisma.appointment.count({ where: { hospitalId: id } }),
        this.prisma.hospitalStaff.count({ where: { hospitalId: id, role: { not: 'HOSPITAL_ADMIN' } } }),
      ]);
      if (encounters + admissions + appointments + staff > 0) {
        throw conflict('HOSPITAL_HAS_ACTIVITY', 'A hospital with staff, patients or activity cannot be moved to another organization', { encounters, admissions, appointments, staff });
      }
    }
    await this.prisma.$transaction(async (tx) => {
      // Conditional write: an edit committed between our read and this write is rejected too.
      const r = await tx.hospital.updateMany({ where: { id, updatedAt: current.updatedAt }, data: data as Prisma.HospitalUncheckedUpdateManyInput });
      if (r.count !== 1) throw conflict('STALE_VERSION', 'This hospital was modified by someone else; reload before saving');
      await this.audit.log(ctx, {
        action: data.status !== undefined ? 'HOSPITAL_STATUS_CHANGED' : 'HOSPITAL_UPDATED',
        resourceType: 'Hospital', resourceId: id,
        metadata: { changed: changed.join(','), ...(data.status !== undefined ? { from: current.status, to: String(data.status) } : {}), ...(data.organizationId !== undefined ? { fromOrganization: current.organizationId, toOrganization: String(data.organizationId) } : {}) },
      }, tx);
    });
    return this.hospital(id);
  }

  async health() {
    const t = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    return { database: 'ok', latencyMs: Date.now() - t, uptimeSeconds: Math.round(process.uptime()) };
  }
}

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class PlatformController {
  constructor(private readonly svc: PlatformService) {}

  @Get() @RequirePermissions(PERMISSIONS.ORG_MANAGE) list() { return this.svc.organizations(); }
  @Post() @RequirePermissions(PERMISSIONS.ORG_MANAGE) create(@Ctx() c: AuthContext, @Body() dto: OrgDto) { return this.svc.createOrganization(c, dto); }
  @Patch(':id') @RequirePermissions(PERMISSIONS.ORG_MANAGE) update(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateOrgDto) {
    if (dto.name === undefined && dto.type === undefined && dto.city === undefined) throw badRequest('NOTHING_TO_UPDATE', 'No field to update');
    return this.svc.updateOrganization(c, id, dto);
  }
  @Post(':id/suspension') @HttpCode(200) @RequirePermissions(PERMISSIONS.ORG_MANAGE) suspend(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SuspendDto) { return this.svc.setSuspended(c, id, dto.suspended); }
  @Get('platform/health') @RequirePermissions(PERMISSIONS.PLATFORM_MONITOR) health() { return this.svc.health(); }
}

/** Platform-wide facility management. Requires HOSPITAL_MANAGE, held only by platform administrators. */
@ApiTags('platform-hospitals')
@ApiBearerAuth()
@Controller('platform/hospitals')
export class PlatformHospitalsController {
  constructor(private readonly svc: PlatformService) {}

  @Get() @RequirePermissions(PERMISSIONS.HOSPITAL_MANAGE) list(@Query() q: HospitalQuery) { return this.svc.hospitals(q); }
  @Get(':id') @RequirePermissions(PERMISSIONS.HOSPITAL_MANAGE) one(@Param('id', ParseUUIDPipe) id: string) { return this.svc.hospital(id); }
  @Post() @RequirePermissions(PERMISSIONS.HOSPITAL_MANAGE) create(@Ctx() c: AuthContext, @Body() dto: CreateHospitalDto) { return this.svc.createHospital(c, dto); }
  @Patch(':id') @RequirePermissions(PERMISSIONS.HOSPITAL_MANAGE) update(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateHospitalDto) {
    if (!EDITABLE.some((k) => dto[k] !== undefined)) throw badRequest('NOTHING_TO_UPDATE', 'No field to update');
    return this.svc.updateHospital(c, id, dto);
  }
}
