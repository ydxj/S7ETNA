import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { LabFlag, LabOrderStatus } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, MaxLength, ValidateNested } from 'class-validator';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { NotificationsService } from '../notifications/notifications';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

class CreateLabOrderDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() encounterId?: string;
  @ApiProperty() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @IsString({ each: true }) testCodes: string[];
  @ApiProperty({ enum: ['ROUTINE', 'URGENT'] }) @IsIn(['ROUTINE', 'URGENT']) priority: 'ROUTINE' | 'URGENT';
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(1000) clinicalInfo?: string;
}
class StatusDto {
  @ApiProperty({ enum: ['RECEIVED', 'IN_PROGRESS', 'CANCELLED'] }) @IsIn(['RECEIVED', 'IN_PROGRESS', 'CANCELLED']) status: 'RECEIVED' | 'IN_PROGRESS' | 'CANCELLED';
  @ApiProperty() @Type(() => Number) @IsInt() version: number;
}
class ResultLineDto {
  @IsString() @Length(1, 20) testCode: string;
  @IsString() @Length(1, 60) value: string;
}
class EnterResultsDto {
  @ApiProperty({ type: [ResultLineDto] }) @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ResultLineDto) results: ResultLineDto[];
  @ApiProperty() @Type(() => Number) @IsInt() version: number;
}

const TRANSITIONS: Record<string, LabOrderStatus[]> = {
  RECEIVED: ['REQUESTED'],
  IN_PROGRESS: ['RECEIVED'],
  CANCELLED: ['REQUESTED', 'RECEIVED', 'IN_PROGRESS'],
};

@Injectable()
export class LaboratoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
    private readonly notifications: NotificationsService,
  ) {}

  tests() {
    return this.prisma.labTestCatalog.findMany({ orderBy: { name: 'asc' } });
  }

  async createOrder(ctx: AuthContext, dto: CreateLabOrderDto) {
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId, hospitalId } = requireTenant(ctx);
    const known = await this.prisma.labTestCatalog.findMany({ where: { code: { in: dto.testCodes } } });
    if (known.length !== new Set(dto.testCodes).size) throw badRequest('UNKNOWN_TEST', 'Unknown laboratory test code');
    const order = await this.prisma.$transaction(async (tx) => {
      const o = await tx.laboratoryOrder.create({ data: { ...dto, testCodes: [...new Set(dto.testCodes)], organizationId, hospitalId, requestedById: ctx.userId } });
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'LAB_ORDERED', resourceType: 'LaboratoryOrder', resourceId: o.id, summary: `Lab request: ${known.map((k) => k.name).join(', ')}`, details: { priority: o.priority } });
      await this.audit.log(ctx, { action: 'LAB_ORDER_CREATED', resourceType: 'LaboratoryOrder', resourceId: o.id, patientId: dto.patientId }, tx);
      return o;
    });
    this.timeline.notifyChanged(dto.patientId, 'LAB_ORDERED');
    return order;
  }

  /** Laboratory worklist: orders for the caller's facility, with minimal patient identity only. */
  async worklist(ctx: AuthContext, status?: string) {
    const { hospitalId } = requireTenant(ctx);
    const statuses = status ? [status as LabOrderStatus] : (['REQUESTED', 'RECEIVED', 'IN_PROGRESS', 'RESULTED'] as LabOrderStatus[]);
    const rows = await this.prisma.laboratoryOrder.findMany({
      where: { hospitalId, status: { in: statuses } },
      include: { patient: { select: { id: true, medicalId: true, firstName: true, lastName: true, dateOfBirth: true, sex: true } }, results: true },
      orderBy: [{ priority: 'desc' }, { requestedAt: 'asc' }],
      take: 100,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.map((r) => r.requestedById) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    const catalog = await this.prisma.labTestCatalog.findMany();
    const cm = new Map(catalog.map((c) => [c.code, c]));
    return rows.map((r) => ({ ...r, requestedBy: um.get(r.requestedById) ?? '—', tests: r.testCodes.map((c) => cm.get(c) ?? { code: c, name: c }) }));
  }

  private async loadForFacility(ctx: AuthContext, id: string) {
    const order = await this.prisma.laboratoryOrder.findUnique({ where: { id } });
    if (!order) throw notFound('LAB_ORDER_NOT_FOUND');
    if (order.hospitalId !== ctx.hospitalId) throw forbidden('LAB_ORDER_OTHER_FACILITY');
    return order;
  }

  async setStatus(ctx: AuthContext, id: string, dto: StatusDto) {
    const order = await this.loadForFacility(ctx, id);
    if (!TRANSITIONS[dto.status].includes(order.status)) throw conflict('INVALID_TRANSITION', `Cannot move from ${order.status} to ${dto.status}`);
    const r = await this.prisma.laboratoryOrder.updateMany({
      where: { id, version: dto.version },
      data: { status: dto.status, version: { increment: 1 }, ...(dto.status === 'RECEIVED' ? { receivedAt: new Date(), receivedById: ctx.userId } : {}) },
    });
    if (r.count !== 1) throw conflict('STALE_VERSION', 'The order was updated by someone else — refresh');
    await this.audit.log(ctx, { action: 'LAB_ORDER_STATUS_CHANGED', resourceType: 'LaboratoryOrder', resourceId: id, patientId: order.patientId, metadata: { to: dto.status } });
    return { ok: true };
  }

  async enterResults(ctx: AuthContext, id: string, dto: EnterResultsDto) {
    const order = await this.loadForFacility(ctx, id);
    if (!['IN_PROGRESS', 'RECEIVED'].includes(order.status)) throw conflict('INVALID_TRANSITION', 'Results can only be entered for received or in-progress orders');
    const catalog = await this.prisma.labTestCatalog.findMany({ where: { code: { in: order.testCodes } } });
    const cm = new Map(catalog.map((c) => [c.code, c]));
    for (const line of dto.results) if (!order.testCodes.includes(line.testCode)) throw badRequest('TEST_NOT_ORDERED', `${line.testCode} was not requested in this order`);
    await this.prisma.$transaction(async (tx) => {
      const r = await tx.laboratoryOrder.updateMany({ where: { id, version: dto.version }, data: { status: 'RESULTED', resultedAt: new Date(), version: { increment: 1 } } });
      if (r.count !== 1) throw conflict('STALE_VERSION', 'The order was updated by someone else — refresh');
      for (const line of dto.results) {
        const t = cm.get(line.testCode)!;
        const n = Number(line.value.replace(',', '.'));
        let flag: LabFlag = 'NORMAL';
        if (Number.isFinite(n) && t.referenceLow !== null && n < Number(t.referenceLow)) flag = 'LOW';
        if (Number.isFinite(n) && t.referenceHigh !== null && n > Number(t.referenceHigh)) flag = 'HIGH';
        await tx.laboratoryResult.create({
          data: {
            orderId: id, testCode: t.code, testName: t.name, value: line.value, unit: t.unit,
            referenceRange: t.referenceText ?? (t.referenceLow !== null ? `${t.referenceLow}–${t.referenceHigh}` : null), flag, enteredById: ctx.userId,
          },
        });
      }
      await this.audit.log(ctx, { action: 'LAB_RESULT_ENTERED', resourceType: 'LaboratoryOrder', resourceId: id, patientId: order.patientId, metadata: { lines: dto.results.length } }, tx);
    });
    return { ok: true };
  }

  /** Four-eyes rule: the validator must not be the person who entered the results. */
  async validate(ctx: AuthContext, id: string) {
    const order = await this.prisma.laboratoryOrder.findUnique({ where: { id }, include: { results: true } });
    if (!order) throw notFound('LAB_ORDER_NOT_FOUND');
    if (order.organizationId !== ctx.organizationId) throw forbidden('LAB_ORDER_OTHER_ORG');
    if (order.status !== 'RESULTED') throw conflict('INVALID_TRANSITION', 'Only resulted orders can be validated');
    if (order.results.some((r) => r.enteredById === ctx.userId)) throw forbidden('FOUR_EYES', 'Results must be validated by a different professional');
    await this.prisma.$transaction(async (tx) => {
      await tx.laboratoryOrder.update({ where: { id }, data: { status: 'VALIDATED', validatedAt: new Date(), validatedById: ctx.userId, version: { increment: 1 } } });
      await this.timeline.record(tx, ctx, {
        patientId: order.patientId, type: 'LAB_RESULT_PUBLISHED', resourceType: 'LaboratoryOrder', resourceId: id,
        summary: `Lab results published (${order.results.length})`, details: { abnormal: order.results.filter((r) => r.flag !== 'NORMAL').length },
      });
      await this.audit.log(ctx, { action: 'LAB_RESULT_VALIDATED', resourceType: 'LaboratoryOrder', resourceId: id, patientId: order.patientId }, tx);
      await this.notifications.create({ userId: order.requestedById, kind: 'LAB_RESULT_AVAILABLE', title: 'Résultats disponibles', body: 'Des résultats de laboratoire que vous avez demandés sont disponibles.', link: `/patients/${order.patientId}`, patientId: order.patientId }, tx);
      const patientUser = await this.notifications.patientUserId(order.patientId, tx);
      if (patientUser) await this.notifications.create({ userId: patientUser, kind: 'LAB_RESULT_AVAILABLE', title: 'S7ETNA', body: 'De nouveaux résultats sont disponibles dans votre dossier.', link: '/record', patientId: order.patientId }, tx);
    });
    this.timeline.notifyChanged(order.patientId, 'LAB_RESULT_PUBLISHED');
    return { ok: true };
  }

  async patientOrders(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    const rows = await this.prisma.laboratoryOrder.findMany({
      where: { patientId, ...this.policy.orgFilter(access), ...(access.level === 'SELF' ? { status: 'VALIDATED' } : {}) },
      include: { results: true },
      orderBy: { requestedAt: 'desc' },
      take: 50,
    });
    const users = await this.prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => [r.requestedById, r.validatedById].filter(Boolean) as string[]) } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    const catalog = await this.prisma.labTestCatalog.findMany();
    const cm = new Map(catalog.map((c) => [c.code, c.name]));
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'laboratory' } });
    return rows.map((r) => ({
      ...r,
      tests: r.testCodes.map((c) => ({ code: c, name: cm.get(c) ?? c })),
      requestedBy: um.get(r.requestedById) ?? '—',
      validatedBy: r.validatedById ? um.get(r.validatedById) ?? '—' : null,
      // Unvalidated values are hidden from everyone but the laboratory worklist.
      results: r.status === 'VALIDATED' ? r.results : [],
    }));
  }
}

@ApiTags('laboratory')
@ApiBearerAuth()
@Controller()
export class LaboratoryController {
  constructor(private readonly svc: LaboratoryService) {}

  @Get('laboratory/tests') tests() { return this.svc.tests(); }

  @Post('laboratory/orders') @RequirePermissions(PERMISSIONS.LAB_ORDER_CREATE)
  create(@Ctx() c: AuthContext, @Body() dto: CreateLabOrderDto) { return this.svc.createOrder(c, dto); }

  @Get('laboratory/orders') @RequirePermissions(PERMISSIONS.LAB_ORDER_PROCESS)
  worklist(@Ctx() c: AuthContext, @Query('status') status?: string) { return this.svc.worklist(c, status); }

  @Post('laboratory/orders/:id/status') @HttpCode(200) @RequirePermissions(PERMISSIONS.LAB_ORDER_PROCESS)
  status(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StatusDto) { return this.svc.setStatus(c, id, dto); }

  @Post('laboratory/orders/:id/results') @HttpCode(200) @RequirePermissions(PERMISSIONS.LAB_RESULT_ENTER)
  results(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EnterResultsDto) { return this.svc.enterResults(c, id, dto); }

  @Post('laboratory/orders/:id/validate') @HttpCode(200) @RequirePermissions(PERMISSIONS.LAB_RESULT_VALIDATE)
  validate(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.validate(c, id); }

  @Get('patients/:id/lab-orders')
  patientOrders(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.patientOrders(c, id); }
}
