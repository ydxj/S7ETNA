import { Global, Injectable, Module } from '@nestjs/common';
import type { AccessDecision } from '@s7etna/shared-types';
import { PERMISSIONS } from '@s7etna/shared-types';
import { AuthContext, forbidden, notFound } from '../common/common';
import { PrismaService } from '../prisma/prisma.service';

export type AccessLevel = AccessDecision['level'];
export type Purpose = 'ADMINISTRATIVE' | 'CLINICAL' | 'EMERGENCY';

export interface PatientAccess extends AccessDecision {
  /** Organisations whose records this principal may see; null = all organisations. */
  visibleOrgIds: string[] | null;
  canReadConfidential: boolean;
}

const RANK: Record<AccessLevel, number> = { NONE: 0, ADMINISTRATIVE: 1, EMERGENCY: 2, CLINICAL: 3, SELF: 3 };

/**
 * The single place where "may this principal see this patient, and how much?" is decided.
 * Every patient-scoped endpoint calls `assert()`; nothing relies on frontend role checks.
 *
 * Rules:
 *  - Patients see their own record (SELF), never anyone else's.
 *  - Hospital and platform administrators get no patient-record access by role alone.
 *  - Professionals need an active care relationship between the patient and their organisation,
 *    or an explicit access grant, or an active emergency-access session.
 *  - Within that, the role decides ADMINISTRATIVE vs CLINICAL depth.
 *  - Records authored by other organisations are visible only with the patient's
 *    NETWORK_SHARING consent (or an organisation-specific consent) — except the emergency summary.
 *  - Suspended organisations lose all access.
 */
@Injectable()
export class AccessPolicyService {
  constructor(private readonly prisma: PrismaService) {}

  async evaluate(ctx: AuthContext, patientId: string): Promise<PatientAccess> {
    const patient = await this.prisma.patient.findUnique({ where: { id: patientId }, select: { id: true, status: true } });
    if (!patient) throw notFound('PATIENT_NOT_FOUND', 'Patient not found');

    const deny = (basis: string[], canEstablishCare = false): PatientAccess => ({
      allowed: false, level: 'NONE', basis, canEstablishCare, visibleOrgIds: [], canReadConfidential: false, emergencySessionId: null,
    });

    if (ctx.role === 'PATIENT') {
      return ctx.patientId === patientId
        ? { allowed: true, level: 'SELF', basis: ['SELF'], canEstablishCare: false, visibleOrgIds: null, canReadConfidential: false }
        : deny(['NOT_OWN_RECORD']);
    }
    if (ctx.role === 'HOSPITAL_ADMIN' || ctx.role === 'PLATFORM_ADMIN') return deny(['ADMIN_ROLE_HAS_NO_RECORD_ACCESS']);
    if (!ctx.organizationId) return deny(['NO_FACILITY_CONTEXT']);

    const org = await this.prisma.organization.findUnique({ where: { id: ctx.organizationId }, select: { status: true } });
    if (org?.status !== 'ACTIVE') return deny(['ORGANIZATION_SUSPENDED']);

    const now = new Date();
    const [care, grant, emergency, consents] = await Promise.all([
      this.prisma.careRelationship.findFirst({ where: { patientId, organizationId: ctx.organizationId, endedAt: null } }),
      this.prisma.accessGrant.findFirst({
        where: {
          patientId, revokedAt: null,
          OR: [{ granteeOrgId: ctx.organizationId }, { granteeUserId: ctx.userId }],
          AND: [{ OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }],
        },
      }),
      this.prisma.emergencyAccessSession.findFirst({
        where: { patientId, userId: ctx.userId, expiresAt: { gt: now } },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.patientConsent.findMany({
        where: { patientId, withdrawnAt: null, scope: { in: ['NETWORK_SHARING', 'ORGANIZATION_SHARING'] } },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const basis: string[] = [];
    let level: AccessLevel = 'NONE';
    const clinicalRole = ctx.permissions.includes(PERMISSIONS.PATIENT_READ_CLINICAL);
    const adminRole = ctx.permissions.includes(PERMISSIONS.PATIENT_READ_ADMIN);

    if (care || grant) {
      if (care) basis.push('CARE_RELATIONSHIP');
      if (grant) basis.push('ACCESS_GRANT');
      level = clinicalRole ? 'CLINICAL' : adminRole ? 'ADMINISTRATIVE' : 'NONE';
    }
    if (emergency && RANK.EMERGENCY > RANK[level]) {
      level = 'EMERGENCY';
      basis.push('EMERGENCY_ACCESS');
    } else if (emergency) basis.push('EMERGENCY_ACCESS');

    if (level === 'NONE') {
      const canEstablish = ctx.permissions.includes(PERMISSIONS.PATIENT_IDENTIFY);
      return { ...deny(['NO_CARE_RELATIONSHIP'], canEstablish), emergencySessionId: null };
    }

    // Cross-organisation visibility from consent. Latest consent per scope wins.
    const network = consents.find((c) => c.scope === 'NETWORK_SHARING');
    const orgConsent = consents.find((c) => c.scope === 'ORGANIZATION_SHARING' && c.organizationId === ctx.organizationId);
    let visibleOrgIds: string[] | null = [ctx.organizationId];
    if (network?.granted) {
      visibleOrgIds = null;
      basis.push('NETWORK_CONSENT');
    } else if (orgConsent?.granted) {
      basis.push('ORGANIZATION_CONSENT');
    }

    return {
      allowed: true,
      level,
      basis,
      canEstablishCare: false,
      visibleOrgIds,
      canReadConfidential: level === 'CLINICAL' && ctx.permissions.includes(PERMISSIONS.PATIENT_READ_CONFIDENTIAL),
      emergencySessionId: emergency?.id ?? null,
    };
  }

  /** Throws 403 unless the principal has at least `min` access for the purpose. */
  async assert(ctx: AuthContext, patientId: string, min: Purpose | 'SELF_OR_CLINICAL' = 'CLINICAL'): Promise<PatientAccess> {
    const a = await this.evaluate(ctx, patientId);
    const ok =
      min === 'ADMINISTRATIVE' ? a.allowed :
      min === 'EMERGENCY' ? RANK[a.level] >= RANK.EMERGENCY :
      a.level === 'CLINICAL' || a.level === 'SELF';
    if (!ok) throw forbidden(a.level === 'NONE' ? 'NO_PATIENT_ACCESS' : 'INSUFFICIENT_ACCESS_LEVEL', 'You are not authorized to access this information');
    return a;
  }

  /** Prisma filter for organisation-owned rows. Rows with a null organisation (patient-reported) are always included. */
  orgFilter(a: PatientAccess, nullable = false): Record<string, unknown> {
    if (a.visibleOrgIds === null) return {};
    return nullable
      ? { OR: [{ organizationId: { in: a.visibleOrgIds } }, { organizationId: null }] }
      : { organizationId: { in: a.visibleOrgIds } };
  }
}

@Global()
@Module({ providers: [AccessPolicyService], exports: [AccessPolicyService] })
export class AccessModule {}
