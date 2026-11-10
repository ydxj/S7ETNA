import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PERMISSIONS, TIMELINE_CATEGORIES, type TimelineCategory } from '@s7etna/shared-types';
import type { Request } from 'express';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx, Public, RequirePermissions } from '../common/common';
import { TimelineService } from '../timeline/timeline.service';
import {
  ActivateAccountDto, DuplicateCheckDto, EstablishCareDto, FlagDuplicateDto, RegisterPatientDto, ResolveDuplicateDto, SearchQuery,
} from './patients.dto';
import { PatientsService } from './patients.service';

@ApiTags('patients')
@ApiBearerAuth()
@Controller('patients')
export class PatientsController {
  constructor(
    private readonly patients: PatientsService,
    private readonly policy: AccessPolicyService,
    private readonly timeline: TimelineService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PATIENT_SEARCH)
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  search(@Ctx() ctx: AuthContext, @Query() q: SearchQuery) {
    return this.patients.search(ctx, q.q);
  }

  @Get('recent')
  @RequirePermissions(PERMISSIONS.PATIENT_REGISTER)
  recent(@Ctx() ctx: AuthContext) {
    return this.patients.recentlyRegistered(ctx);
  }

  @Post('duplicate-check')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PATIENT_REGISTER)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  async duplicateCheck(@Ctx() ctx: AuthContext, @Body() dto: DuplicateCheckDto) {
    const candidates = await this.patients.findDuplicateCandidates(dto);
    await this.audit.log(ctx, { action: 'DUPLICATE_CHECK', metadata: { candidates: candidates.length } });
    return { candidates };
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PATIENT_REGISTER)
  register(@Ctx() ctx: AuthContext, @Body() dto: RegisterPatientDto) {
    return this.patients.register(ctx, dto);
  }

  @Public()
  @Post('activate')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  activate(@Body() dto: ActivateAccountDto, @Req() req: Request) {
    return this.patients.activateAccount(dto, req.ip);
  }

  @Get('duplicate-flags')
  @RequirePermissions(PERMISSIONS.IDENTITY_RECONCILE)
  duplicateFlags(@Ctx() ctx: AuthContext) {
    return this.patients.listDuplicateFlags(ctx);
  }

  @Post('duplicate-flags/:flagId/resolve')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.IDENTITY_RECONCILE)
  resolveDuplicate(@Ctx() ctx: AuthContext, @Param('flagId', ParseUUIDPipe) flagId: string, @Body() dto: ResolveDuplicateDto) {
    return this.patients.resolveDuplicate(ctx, flagId, dto.decision, dto.survivorId, dto.note);
  }

  @Get(':id')
  header(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.header(ctx, id);
  }

  @Get(':id/summary')
  summary(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.patients.summary(ctx, id);
  }

  @Get(':id/timeline')
  async timelineList(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Query('before') before?: string, @Query('category') category?: string, @Query('limit') limit?: string) {
    const access = await this.policy.assert(ctx, id, 'ADMINISTRATIVE');
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId: id, metadata: { section: 'timeline' } });
    const d = before ? new Date(before) : undefined;
    const types = category && category in TIMELINE_CATEGORIES ? TIMELINE_CATEGORIES[category as TimelineCategory] : undefined;
    const n = Number(limit);
    return { items: await this.timeline.list(access, id, { before: d && !isNaN(d.getTime()) ? d : undefined, types, limit: Number.isFinite(n) && n > 0 ? n : 150 }) };
  }

  @Post(':id/care-relationship')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PATIENT_IDENTIFY)
  establishCare(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: EstablishCareDto) {
    return this.patients.establishCare(ctx, id, dto.reason, dto.method);
  }

  @Post(':id/duplicate-flags')
  @RequirePermissions(PERMISSIONS.PATIENT_SEARCH)
  flag(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FlagDuplicateDto) {
    return this.patients.flagDuplicate(ctx, id, dto.otherPatientId, dto.reason);
  }
}
