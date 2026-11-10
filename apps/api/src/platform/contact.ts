import { randomBytes } from 'node:crypto';
import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { PERMISSIONS } from '@s7etna/shared-types';
import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx, Public, RequirePermissions } from '../common/common';
import { PrismaService } from '../prisma/prisma.service';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const ROLES = ['ETABLISSEMENT', 'PROFESSIONNEL', 'INSTITUTION', 'PARTENAIRE_TECHNIQUE', 'AUTRE'] as const;

class ContactDto {
  @Transform(trim) @IsString() @Length(2, 120) name: string;
  @Transform(trim) @IsEmail() @MaxLength(160) email: string;
  @IsOptional() @Transform(trim) @IsString() @MaxLength(160) organization?: string;
  @IsIn(ROLES) role: (typeof ROLES)[number];
  @Transform(trim) @IsString() @Length(10, 2000) message: string;
  /** Honeypot: humans leave it empty; filled submissions are acknowledged but never stored. */
  @IsOptional() @IsString() @MaxLength(500) website?: string;
}

/** Public website contact requests. Stores no medical data; listed only to platform administrators. */
@ApiTags('public')
@Controller()
export class ContactController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  @Public()
  @Post('public/contact')
  @HttpCode(201)
  @Throttle({ default: { limit: 5, ttl: 600000 } })
  async create(@Body() dto: ContactDto) {
    const { website: honeypot, ...data } = dto;
    if (honeypot) return { ok: true, reference: randomBytes(4).toString('hex').toUpperCase() };
    const row = await this.prisma.contactRequest.create({ data: { ...data, email: data.email.toLowerCase() } });
    return { ok: true, reference: row.id.slice(0, 8).toUpperCase() };
  }

  @Get('organizations/contact-requests')
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  async list(@Ctx() ctx: AuthContext) {
    await this.audit.log(ctx, { action: 'CONTACT_REQUESTS_VIEWED' });
    return this.prisma.contactRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  @Post('organizations/contact-requests/:id/handled')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.ORG_MANAGE)
  async handled(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.contactRequest.update({ where: { id }, data: { handledAt: new Date() } });
    await this.audit.log(ctx, { action: 'CONTACT_REQUEST_HANDLED', resourceType: 'ContactRequest', resourceId: id });
    return { ok: true };
  }
}
