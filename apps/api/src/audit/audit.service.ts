import { Controller, Get, Injectable, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { PERMISSIONS } from '@s7etna/shared-types';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { AuthContext, Ctx, PageQuery, paginate, RequirePermissions } from '../common/common';
import { sha256 } from '../common/crypto';
import { PrismaService, Tx } from '../prisma/prisma.service';

export interface AuditEntry {
  action: string;
  outcome?: 'SUCCESS' | 'DENIED' | 'FAILURE';
  resourceType?: string;
  resourceId?: string;
  patientId?: string | null;
  /** Never put clinical content here — identifiers, counts and codes only. */
  metadata?: Record<string, unknown>;
}

export const GENESIS = '0'.repeat(64);

/**
 * Append-only, hash-chained audit trail. Each row's hash covers the previous row's hash and
 * its own canonical content, so any edit or deletion breaks verification. The database also
 * blocks UPDATE/DELETE with a trigger (see migration). Writes are serialized with a
 * transaction-scoped advisory lock so the chain stays linear under concurrency.
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(ctx: Partial<AuthContext> | null, entry: AuditEntry, tx?: Tx): Promise<void> {
    const write = async (t: Tx) => {
      await t.$executeRaw`SELECT pg_advisory_xact_lock(732001)`;
      const last = await t.auditLog.findFirst({ orderBy: { id: 'desc' }, select: { hash: true } });
      const prevHash = last?.hash ?? GENESIS;
      const occurredAt = new Date();
      const row = {
        occurredAt: occurredAt.toISOString(),
        actorId: ctx?.userId ?? null,
        actorRole: ctx?.role ?? null,
        organizationId: ctx?.organizationId ?? null,
        hospitalId: ctx?.hospitalId ?? null,
        action: entry.action,
        outcome: entry.outcome ?? 'SUCCESS',
        resourceType: entry.resourceType ?? null,
        resourceId: entry.resourceId ?? null,
        patientId: entry.patientId ?? null,
        ip: ctx?.ip ?? null,
        correlationId: ctx?.correlationId ?? null,
        // Normalise through JSON so the hashed form equals what JSONB stores (undefined keys dropped).
        metadata: JSON.parse(JSON.stringify(entry.metadata ?? {})) as Record<string, unknown>,
      };
      const hash = sha256(prevHash + canonical(row));
      await t.auditLog.create({
        data: { ...row, occurredAt, metadata: row.metadata as Prisma.InputJsonValue, prevHash, hash },
      });
    };
    if (tx) await write(tx);
    else await this.prisma.$transaction(write);
  }

  /** Recomputes the whole chain. O(n) — intended for scheduled integrity checks and demos. */
  async verifyChain(): Promise<{ ok: boolean; checked: number; brokenAtId?: string }> {
    let prev = GENESIS;
    let checked = 0;
    let cursor: bigint | undefined;
    for (;;) {
      const batch = await this.prisma.auditLog.findMany({
        orderBy: { id: 'asc' },
        take: 1000,
        ...(cursor !== undefined ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      if (!batch.length) break;
      for (const r of batch) {
        const row = {
          occurredAt: r.occurredAt.toISOString(), actorId: r.actorId, actorRole: r.actorRole, organizationId: r.organizationId,
          hospitalId: r.hospitalId, action: r.action, outcome: r.outcome, resourceType: r.resourceType, resourceId: r.resourceId,
          patientId: r.patientId, ip: r.ip, correlationId: r.correlationId, metadata: r.metadata,
        };
        if (r.prevHash !== prev || sha256(prev + canonical(row)) !== r.hash) return { ok: false, checked, brokenAtId: r.id.toString() };
        prev = r.hash;
        checked++;
      }
      cursor = batch[batch.length - 1].id;
    }
    return { ok: true, checked };
  }
}

export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return `[${v.map(canonical).join(',')}]`;
  const o = v as Record<string, unknown>;
  return `{${Object.keys(o).sort().map((k) => `${JSON.stringify(k)}:${canonical(o[k])}`).join(',')}}`;
}

/** Coarse groupings for the audit viewer. Anything not listed falls under ADMIN. */
export const AUDIT_CATEGORIES = {
  ACCESS: ['PATIENT_RECORD_ACCESS', 'PATIENT_HEADER_VIEWED', 'PATIENT_IDENTIFIED_QR', 'PATIENT_IDENTIFIED_NFC', 'PATIENT_IDENTIFIED_MEDICAL_ID', 'IDENTIFICATION_FAILED', 'PATIENT_SEARCH', 'PATIENT_DIRECTORY_VIEWED', 'EMERGENCY_ACCESS_GRANTED', 'EMERGENCY_SUMMARY_VIEWED', 'EMERGENCY_ACCESS_REVIEWED', 'MEDICAL_RECORD_EXPORTED'],
  CLINICAL: ['MEDICATION_ADMINISTRATION_RECORDED', 'ENCOUNTER_CREATED', 'ENCOUNTER_UPDATED', 'ENCOUNTER_COMPLETED', 'DIAGNOSIS_CREATED', 'PRESCRIPTION_CREATED', 'PRESCRIPTION_CANCELLED', 'LAB_ORDER_CREATED', 'LAB_ORDER_STATUS_CHANGED', 'LAB_RESULT_ENTERED', 'LAB_RESULT_VALIDATED', 'OBSERVATION_CREATED', 'ALLERGY_RECORDED', 'CONDITION_RECORDED', 'DISCHARGE_SUMMARY_WRITTEN', 'MEDICAL_RECORD_AMENDED', 'DOCUMENT_UPLOADED', 'PATIENT_ADMITTED', 'PATIENT_DISCHARGED'],
  SECURITY: ['LOGIN_SUCCESS', 'LOGIN_FAILED', 'DEMO_LOGIN', 'LOGOUT', 'REAUTH_FAILED', 'REFRESH_TOKEN_REUSE', 'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED', 'DEVICE_REVOKED', 'QR_CREDENTIALS_REVOKED', 'PATIENT_ACTIVATION_FAILED', 'PERMISSIONS_CHANGED'],
} as const;

class AuditQuery extends PageQuery {
  @IsOptional() @IsIn(['ACCESS', 'CLINICAL', 'SECURITY', 'ADMIN']) category?: 'ACCESS' | 'CLINICAL' | 'SECURITY' | 'ADMIN';
  @IsOptional() @IsUUID() patientId?: string;
  @IsOptional() @IsString() action?: string;
}

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditController {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Hospital admins see their own organisation's trail; platform admins see platform-wide. */
  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  async list(@Ctx() ctx: AuthContext, @Query() q: AuditQuery) {
    const { skip, take, page, pageSize } = paginate(q);
    const where: Prisma.AuditLogWhereInput = {
      ...(ctx.role === 'PLATFORM_ADMIN' ? {} : { organizationId: ctx.organizationId }),
      ...(q.patientId ? { patientId: q.patientId } : {}),
      ...(q.action ? { action: q.action } : {}),
      ...(q.category && q.category !== 'ADMIN' ? { action: { in: [...AUDIT_CATEGORIES[q.category]] } } : {}),
      ...(q.category === 'ADMIN' ? { action: { notIn: Object.values(AUDIT_CATEGORIES).flat() as string[] } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({ where, orderBy: { id: 'desc' }, skip, take }),
      this.prisma.auditLog.count({ where }),
    ]);
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))] as string[];
    const actors = await this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, displayName: true } });
    const names = new Map(actors.map((a) => [a.id, a.displayName]));
    await this.audit.log(ctx, { action: 'AUDIT_LOG_VIEWED', metadata: { page } });
    return {
      items: rows.map((r) => ({ ...r, id: r.id.toString(), actorName: r.actorId ? names.get(r.actorId) ?? null : null })),
      total, page, pageSize,
    };
  }

  @Get('verify')
  @RequirePermissions(PERMISSIONS.AUDIT_READ)
  verify() {
    return this.audit.verifyChain();
  }
}
