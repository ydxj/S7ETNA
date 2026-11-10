import { Body, Controller, Get, Injectable, Param, ParseUUIDPipe, Post, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { DocumentCategory } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { IsIn, IsString, IsUUID, Length } from 'class-validator';
import { randomUUID } from 'crypto';
import type { Response } from 'express';
import { mkdir, readFile, writeFile } from 'fs/promises';
import { join, resolve } from 'path';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, Ctx, forbidden, notFound, RequirePermissions, requireTenant } from '../common/common';
import { sha256 } from '../common/crypto';
import { loadConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';

const CATEGORIES = ['PRESCRIPTION', 'LAB_REPORT', 'IMAGING_REPORT', 'DISCHARGE_SUMMARY', 'CONSULTATION_REPORT', 'ADMINISTRATIVE', 'OTHER'] as const;

class UploadDto {
  @IsUUID() patientId: string;
  @IsIn(CATEGORIES) category: DocumentCategory;
  @IsString() @Length(2, 160) title: string;
}

/** Content is identified by magic bytes — the client-declared MIME type is never trusted. */
export function sniffMime(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (buf[0] === 0x89 && buf.subarray(1, 4).toString('latin1') === 'PNG') return 'image/png';
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  return null;
}

/**
 * Malware-scanning hook. In this environment it rejects the EICAR test signature and PDFs with
 * embedded JavaScript/launch actions; production deployments route uploads through ClamAV
 * (clamd INSTREAM) before persisting — see documentation/security/SECURITY.md.
 */
export function scanUpload(buf: Buffer, mime: string): string | null {
  const text = buf.toString('latin1');
  if (text.includes('EICAR-STANDARD-ANTIVIRUS-TEST-FILE')) return 'MALWARE_SIGNATURE';
  if (mime === 'application/pdf' && /\/(JavaScript|JS|Launch|EmbeddedFile)\b/.test(text)) return 'ACTIVE_PDF_CONTENT';
  return null;
}

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService, private readonly policy: AccessPolicyService, private readonly audit: AuditService, private readonly timeline: TimelineService) {}

  private dir() {
    return resolve(loadConfig().documentDir);
  }

  async upload(ctx: AuthContext, dto: UploadDto, file?: Express.Multer.File) {
    if (!file?.buffer?.length) throw badRequest('FILE_REQUIRED', 'A file is required');
    await this.policy.assert(ctx, dto.patientId, 'CLINICAL');
    const { organizationId } = requireTenant(ctx);
    const mime = sniffMime(file.buffer);
    if (!mime) throw badRequest('UNSUPPORTED_FILE', 'Only PDF, PNG and JPEG documents are accepted');
    const threat = scanUpload(file.buffer, mime);
    if (threat) {
      await this.audit.log(ctx, { action: 'DOCUMENT_REJECTED', outcome: 'DENIED', patientId: dto.patientId, metadata: { reason: threat } });
      throw badRequest('FILE_REJECTED', 'The file was rejected by the security scan');
    }
    const key = `${randomUUID()}.bin`;
    await mkdir(this.dir(), { recursive: true });
    await writeFile(join(this.dir(), key), file.buffer, { mode: 0o600 });
    const doc = await this.prisma.$transaction(async (tx) => {
      const d = await tx.medicalDocument.create({
        data: { patientId: dto.patientId, organizationId, uploadedById: ctx.userId, category: dto.category, title: dto.title, mimeType: mime, sizeBytes: file.size, storageKey: key, sha256: sha256(file.buffer) },
      });
      await this.timeline.record(tx, ctx, { patientId: dto.patientId, type: 'DOCUMENT_ADDED', resourceType: 'MedicalDocument', resourceId: d.id, summary: `Document: ${d.title}`, details: { category: d.category } });
      await this.audit.log(ctx, { action: 'DOCUMENT_UPLOADED', resourceType: 'MedicalDocument', resourceId: d.id, patientId: dto.patientId, metadata: { mime, size: file.size } }, tx);
      return d;
    });
    this.timeline.notifyChanged(dto.patientId, 'DOCUMENT_ADDED');
    return doc;
  }

  async list(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'SELF_OR_CLINICAL');
    return this.prisma.medicalDocument.findMany({ where: { patientId, ...this.policy.orgFilter(access) }, orderBy: { createdAt: 'desc' } });
  }

  async download(ctx: AuthContext, id: string) {
    const d = await this.prisma.medicalDocument.findUnique({ where: { id } });
    if (!d) throw notFound('DOCUMENT_NOT_FOUND');
    const access = await this.policy.assert(ctx, d.patientId, 'SELF_OR_CLINICAL');
    if (access.visibleOrgIds && !access.visibleOrgIds.includes(d.organizationId)) throw forbidden('NO_PATIENT_ACCESS');
    const buf = await readFile(join(this.dir(), d.storageKey));
    if (sha256(buf) !== d.sha256) throw new Error('Document integrity check failed');
    await this.audit.log(ctx, { action: 'MEDICAL_RECORD_EXPORTED', resourceType: 'MedicalDocument', resourceId: id, patientId: d.patientId });
    return { doc: d, buf };
  }
}

@ApiTags('documents')
@ApiBearerAuth()
@Controller()
export class DocumentsController {
  constructor(private readonly svc: DocumentsService) {}

  @Post('documents')
  @ApiConsumes('multipart/form-data')
  @RequirePermissions(PERMISSIONS.DOCUMENT_UPLOAD)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: loadConfigSafe(), files: 1 } }))
  upload(@Ctx() c: AuthContext, @Body() dto: UploadDto, @UploadedFile() file?: Express.Multer.File) {
    return this.svc.upload(c, dto, file);
  }

  @Get('patients/:id/documents')
  list(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.list(c, id); }

  @Get('documents/:id/download')
  async download(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const { doc, buf } = await this.svc.download(c, id);
    res.set({ 'Content-Type': doc.mimeType, 'Content-Disposition': `attachment; filename="document-${doc.id}${doc.mimeType === 'application/pdf' ? '.pdf' : doc.mimeType === 'image/png' ? '.png' : '.jpg'}"`, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    return new StreamableFile(buf);
  }
}

function loadConfigSafe() {
  const n = Number(process.env.MAX_UPLOAD_BYTES);
  return Number.isFinite(n) && n > 0 ? n : 10 * 1024 * 1024;
}
