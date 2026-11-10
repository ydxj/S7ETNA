import { Injectable } from '@nestjs/common';
import { Patient, Prisma } from '@prisma/client';
import type { CriticalAlert, PatientIdentity } from '@s7etna/shared-types';
import { PERMISSIONS } from '@s7etna/shared-types';
import { initials } from '@s7etna/shared-utilities';
import { isValidMedicalId, nameSimilarity, normalizeMedicalId, normalizeName, normalizePhone } from '@s7etna/validation';
import { AccessPolicyService, PatientAccess } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, conflict, forbidden, notFound, requireTenant } from '../common/common';
import { generateMedicalId, hashPassword, hmac, randomToken, sha256 } from '../common/crypto';
import { loadConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { TimelineService } from '../timeline/timeline.service';
import type { DuplicateCheckDto, RegisterPatientDto } from './patients.dto';

export function toIdentity(p: Patient): PatientIdentity {
  return {
    id: p.id,
    medicalId: p.medicalId,
    firstName: p.firstName,
    lastName: p.lastName,
    firstNameAr: p.firstNameAr,
    lastNameAr: p.lastNameAr,
    dateOfBirth: p.dateOfBirth.toISOString().slice(0, 10),
    sex: p.sex,
    city: p.city,
    photoInitials: initials(p.firstName, p.lastName),
  };
}

const mask = (s: string | null | undefined, keep = 2) => (s ? `${'•'.repeat(Math.max(0, s.length - keep))}${s.slice(-keep)}` : null);

@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly timeline: TimelineService,
  ) {}

  /* ───────────── Duplicate detection (never auto-merges) ───────────── */

  async findDuplicateCandidates(dto: DuplicateCheckDto) {
    const cfg = loadConfig();
    const dob = new Date(dto.dateOfBirth);
    const full = `${dto.firstName} ${dto.lastName}`;
    const reasons = new Map<string, { patient: Patient; score: number; reasons: string[] }>();
    const add = (p: Patient, score: number, reason: string) => {
      const cur = reasons.get(p.id) ?? { patient: p, score: 0, reasons: [] };
      cur.score = Math.max(cur.score, score);
      cur.reasons.push(reason);
      reasons.set(p.id, cur);
    };

    const sameDob = await this.prisma.patient.findMany({ where: { dateOfBirth: dob, status: 'ACTIVE' }, take: 500 });
    for (const p of sameDob) {
      const sim = Math.max(nameSimilarity(full, `${p.firstName} ${p.lastName}`), nameSimilarity(`${dto.lastName} ${dto.firstName}`, `${p.firstName} ${p.lastName}`));
      if (sim >= 0.72) add(p, 0.5 + sim / 2, sim > 0.95 ? 'SAME_NAME_AND_DOB' : 'SIMILAR_NAME_SAME_DOB');
    }
    if (dto.phone) {
      const phone = normalizePhone(dto.phone);
      for (const p of await this.prisma.patient.findMany({ where: { phone, status: 'ACTIVE' }, take: 20 })) {
        const sim = nameSimilarity(full, `${p.firstName} ${p.lastName}`);
        add(p, 0.4 + sim * 0.5, 'SAME_PHONE');
      }
    }
    if (dto.cin) {
      const hit = await this.prisma.patientIdentifier.findUnique({
        where: { system_valueHash: { system: 'CIN', valueHash: hmac(cfg.identityPepper, `CIN:${dto.cin.toUpperCase()}`) } },
        include: { patient: true },
      });
      if (hit) add(hit.patient, 1, 'SAME_NATIONAL_ID');
    }
    return [...reasons.values()]
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map(({ patient, score, reasons }) => ({
        ...toIdentity(patient),
        phoneMasked: mask(patient.phone, 3),
        score: Math.round(score * 100) / 100,
        reasons,
      }));
  }

  /* ───────────── Registration ───────────── */

  async register(ctx: AuthContext, dto: RegisterPatientDto) {
    const { organizationId, hospitalId } = requireTenant(ctx);
    const cfg = loadConfig();
    const candidates = await this.findDuplicateCandidates(dto);
    const exactId = candidates.find((c) => c.reasons.includes('SAME_NATIONAL_ID'));
    if (exactId) {
      throw conflict('EXISTING_IDENTITY', `A patient with this national ID already exists (${exactId.medicalId}). Reuse the existing Medical ID.`);
    }
    if (candidates.length && !dto.confirmNoDuplicate) {
      throw conflict('POSSIBLE_DUPLICATES', 'Potential duplicate identities found — review them before creating a new Medical ID');
    }

    const activationCode = randomToken(6).replace(/[-_]/g, 'x').slice(0, 8).toUpperCase();
    for (let attempt = 0; attempt < 5; attempt++) {
      const medicalId = generateMedicalId(cfg.medicalIdPrefix, cfg.medicalIdCountry);
      try {
        const patient = await this.prisma.$transaction(async (tx) => {
          const p = await tx.patient.create({
            data: {
              medicalId,
              firstName: dto.firstName.trim(),
              lastName: dto.lastName.trim().toUpperCase(),
              firstNameAr: dto.firstNameAr?.trim() || null,
              lastNameAr: dto.lastNameAr?.trim() || null,
              searchName: normalizeName(`${dto.firstName}${dto.lastName}`),
              dateOfBirth: new Date(dto.dateOfBirth),
              sex: dto.sex,
              phone: dto.phone ? normalizePhone(dto.phone) : null,
              email: dto.email?.toLowerCase() ?? null,
              addressLine: dto.addressLine ?? null,
              city: dto.city ?? null,
              preferredLanguage: dto.preferredLanguage ?? 'fr',
              registeredById: ctx.userId,
              registeredAtHospitalId: hospitalId,
              activationCodeHash: sha256(activationCode),
              activationExpiresAt: new Date(Date.now() + 30 * 86400000),
            },
          });
          if (dto.cin) {
            await tx.patientIdentifier.create({
              data: { patientId: p.id, system: 'CIN', valueHash: hmac(cfg.identityPepper, `CIN:${dto.cin.toUpperCase()}`), masked: mask(dto.cin.toUpperCase(), 3)! },
            });
          }
          if (dto.emergencyContact) {
            await tx.emergencyContact.create({ data: { patientId: p.id, ...dto.emergencyContact, phone: normalizePhone(dto.emergencyContact.phone) } });
          }
          await tx.careRelationship.create({ data: { patientId: p.id, organizationId, reason: 'REGISTRATION', establishedById: ctx.userId } });
          await tx.patientConsent.create({ data: { patientId: p.id, scope: 'NETWORK_SHARING', granted: !!dto.networkConsent, recordedById: ctx.userId } });
          if (candidates.length) {
            // Reception confirmed none match; keep an auditable trail for identity reconciliation.
            for (const c of candidates.slice(0, 3)) {
              await tx.duplicateFlag.create({
                data: { patientAId: p.id, patientBId: c.id, score: c.score, reason: `Registered despite candidate: ${c.reasons.join(',')}`, flaggedById: ctx.userId, status: 'CONFIRMED_DIFFERENT' },
              });
            }
          }
          await this.timeline.record(tx, ctx, {
            patientId: p.id, type: 'PATIENT_REGISTERED', resourceType: 'Patient', resourceId: p.id,
            summary: 'Patient registered', details: { medicalId }, sensitivity: 'ADMINISTRATIVE',
          });
          await this.audit.log(ctx, { action: 'PATIENT_REGISTERED', resourceType: 'Patient', resourceId: p.id, patientId: p.id, metadata: { duplicatesReviewed: candidates.length } }, tx);
          return p;
        });
        return { patient: toIdentity(patient), activation: { medicalId, activationCode, expiresInDays: 30 } };
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002' && String(e.meta?.target).includes('medicalId')) continue;
        throw e;
      }
    }
    throw new Error('Could not allocate a unique Medical ID');
  }

  /** Mobile onboarding: the patient proves possession of the one-time code handed over at registration. */
  async activateAccount(dto: { medicalId: string; activationCode: string; email: string; password: string }, ip?: string) {
    const medicalId = normalizeMedicalId(dto.medicalId);
    const p = await this.prisma.patient.findUnique({ where: { medicalId } });
    const ok = p && p.activationCodeHash && p.activationExpiresAt && p.activationExpiresAt > new Date() && p.activationCodeHash === sha256(dto.activationCode.trim().toUpperCase()) && !p.userId;
    if (!ok || !p) {
      await this.audit.log({ ip }, { action: 'PATIENT_ACTIVATION_FAILED', outcome: 'DENIED' });
      throw badRequest('ACTIVATION_INVALID', 'Invalid Medical ID or activation code');
    }
    const email = dto.email.toLowerCase();
    if (await this.prisma.user.findUnique({ where: { email } })) throw conflict('EMAIL_IN_USE', 'This email is already used');
    await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { email, passwordHash: await hashPassword(dto.password), displayName: `${p.firstName} ${p.lastName}`, locale: p.preferredLanguage, roles: { create: { role: 'PATIENT' } } },
      });
      await tx.patient.update({ where: { id: p.id }, data: { userId: user.id, activationCodeHash: null, activationExpiresAt: null } });
      await this.audit.log({ userId: user.id, role: 'PATIENT', ip }, { action: 'PATIENT_ACCOUNT_ACTIVATED', patientId: p.id }, tx);
    });
    return { ok: true };
  }

  /* ───────────── Search & retrieval ───────────── */

  async search(ctx: AuthContext, q: string) {
    const term = q.trim();
    if (term.length < 2) return { items: [] };
    const cfg = loadConfig();
    const normalized = normalizeMedicalId(term);
    if (isValidMedicalId(normalized, cfg.medicalIdPrefix, cfg.medicalIdCountry)) {
      const p = await this.prisma.patient.findUnique({ where: { medicalId: normalized } });
      await this.audit.log(ctx, { action: 'PATIENT_SEARCH', metadata: { by: 'MEDICAL_ID', found: !!p }, patientId: p?.id });
      if (!p) return { items: [] };
      const access = await this.policy.evaluate(ctx, p.id);
      return { items: [{ ...toIdentity(p), access: strip(access) }] };
    }
    // Free-text search is restricted to patients already known to the caller's organisation.
    const { organizationId } = requireTenant(ctx);
    const key = normalizeName(term);
    const rows = await this.prisma.patient.findMany({
      where: {
        status: 'ACTIVE',
        careRelations: { some: { organizationId, endedAt: null } },
        OR: [
          { searchName: { contains: key } },
          { lastName: { contains: term, mode: 'insensitive' } },
          { firstName: { contains: term, mode: 'insensitive' } },
          { medicalId: { contains: term.toUpperCase() } },
        ],
      },
      take: 20,
      orderBy: { lastName: 'asc' },
    });
    await this.audit.log(ctx, { action: 'PATIENT_SEARCH', metadata: { by: 'NAME', results: rows.length } });
    return { items: await Promise.all(rows.map(async (p) => ({ ...toIdentity(p), access: strip(await this.policy.evaluate(ctx, p.id)) }))) };
  }

  async recentlyRegistered(ctx: AuthContext) {
    const { hospitalId } = requireTenant(ctx);
    const rows = await this.prisma.patient.findMany({ where: { registeredAtHospitalId: hospitalId }, orderBy: { createdAt: 'desc' }, take: 8 });
    return rows.map((p) => ({ ...toIdentity(p), registeredAt: p.createdAt }));
  }

  async header(ctx: AuthContext, patientId: string) {
    const p = await this.prisma.patient.findUnique({ where: { id: patientId } });
    if (!p) throw notFound('PATIENT_NOT_FOUND');
    const access = await this.policy.evaluate(ctx, patientId);
    if (!access.allowed && !access.canEstablishCare) throw forbidden('NO_PATIENT_ACCESS');
    await this.audit.log(ctx, { action: 'PATIENT_HEADER_VIEWED', patientId, outcome: access.allowed ? 'SUCCESS' : 'DENIED' });
    return { patient: toIdentity(p), access: strip(access) };
  }

  /** Overview for the profile screen: depth depends on the access level. */
  async summary(ctx: AuthContext, patientId: string) {
    const access = await this.policy.assert(ctx, patientId, 'ADMINISTRATIVE');
    const p = await this.prisma.patient.findUniqueOrThrow({
      where: { id: patientId },
      include: { emergencyContacts: true, identifiers: { select: { system: true, masked: true } } },
    });
    const activeAdmission = await this.prisma.hospitalAdmission.findFirst({
      where: { patientId, status: 'ADMITTED', ...this.policy.orgFilter(access) },
      include: { department: true, beds: { where: { endAt: null }, include: { bed: { include: { room: true } } } } },
    });
    const base = {
      patient: toIdentity(p),
      access: strip(access),
      demographics: {
        phone: p.phone, email: p.email, addressLine: p.addressLine, city: p.city, preferredLanguage: p.preferredLanguage,
        identifiers: p.identifiers, emergencyContacts: p.emergencyContacts,
      },
      activeAdmission: activeAdmission
        ? {
            id: activeAdmission.id, department: activeAdmission.department.name, admittedAt: activeAdmission.admittedAt,
            bed: activeAdmission.beds[0] ? `${activeAdmission.beds[0].bed.room.number}-${activeAdmission.beds[0].bed.label}` : null,
            reason: access.level === 'CLINICAL' || access.level === 'SELF' ? activeAdmission.reason : null,
          }
        : null,
    };
    if (access.level === 'ADMINISTRATIVE') {
      await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'summary', level: access.level } });
      return { ...base, clinical: null };
    }
    const clinical = await this.clinicalSummary(access, patientId);
    await this.audit.log(ctx, { action: 'PATIENT_RECORD_ACCESS', patientId, metadata: { section: 'summary', level: access.level } });
    return { ...base, bloodType: p.bloodType ? { value: p.bloodType, verification: p.bloodTypeVerification } : null, clinical };
  }

  async clinicalSummary(access: PatientAccess, patientId: string) {
    const orgNullable = this.policy.orgFilter(access, true);
    const org = this.policy.orgFilter(access);
    const [allergies, conditions, activeItems, vitals, encounters] = await Promise.all([
      this.prisma.allergy.findMany({ where: { patientId, status: 'ACTIVE', ...orgNullable }, orderBy: { severity: 'desc' } }),
      this.prisma.condition.findMany({ where: { patientId, status: 'ACTIVE', ...orgNullable }, orderBy: { recordedAt: 'desc' } }),
      this.prisma.prescriptionItem.findMany({
        where: { status: 'ACTIVE', endDate: { gte: new Date() }, prescription: { patientId, status: 'ACTIVE', ...org } },
        include: { medication: true, prescription: { select: { prescriberId: true, signedAt: true } } },
      }),
      this.prisma.observation.findMany({ where: { patientId, category: 'VITAL_SIGN', status: 'ACTIVE', ...org }, orderBy: { effectiveAt: 'desc' }, take: 40 }),
      this.prisma.encounter.findMany({ where: { patientId, ...org }, orderBy: { startedAt: 'desc' }, take: 5 }),
    ]);
    const latestVitals: Record<string, { value: number; unit: string | null; at: Date; interpretation: string | null }> = {};
    for (const v of vitals) if (!latestVitals[v.code]) latestVitals[v.code] = { value: Number(v.valueNumeric), unit: v.unit, at: v.effectiveAt, interpretation: v.interpretation };
    const alerts: CriticalAlert[] = [
      ...allergies.map((a) => ({ kind: 'ALLERGY' as const, label: a.substance, severity: a.severity, verification: a.verification })),
      ...conditions.filter((c) => c.severity === 'HIGH' || c.severity === 'CRITICAL').map((c) => ({ kind: 'CONDITION' as const, label: c.name, severity: c.severity, verification: c.verification })),
    ];
    const prescriberIds = [...new Set(activeItems.map((i) => i.prescription.prescriberId))];
    const prescribers = await this.prisma.user.findMany({ where: { id: { in: prescriberIds } }, select: { id: true, displayName: true } });
    const pm = new Map(prescribers.map((u) => [u.id, u.displayName]));
    return {
      alerts,
      allergies,
      conditions,
      activeMedications: activeItems.map((i) => ({
        id: i.id, name: i.medication.name, activeIngredient: i.medication.activeIngredient, strength: i.medication.strength,
        doseAmount: i.doseAmount.toString(), doseUnit: i.doseUnit, route: i.route, timesOfDay: i.timesOfDay,
        startDate: i.startDate, endDate: i.endDate, instructions: i.instructions, prescriber: pm.get(i.prescription.prescriberId) ?? '—',
      })),
      latestVitals,
      recentEncounters: encounters.map((e) => ({ id: e.id, type: e.type, status: e.status, chiefComplaint: e.chiefComplaint, startedAt: e.startedAt })),
    };
  }

  async establishCare(ctx: AuthContext, patientId: string, reason: string, method: string) {
    if (!ctx.permissions.includes(PERMISSIONS.PATIENT_IDENTIFY)) throw forbidden('PERMISSION_DENIED');
    const { organizationId } = requireTenant(ctx);
    const existing = await this.prisma.careRelationship.findUnique({ where: { patientId_organizationId: { patientId, organizationId } } });
    if (existing && !existing.endedAt) return { ok: true, existing: true };
    await this.prisma.$transaction(async (tx) => {
      if (existing) await tx.careRelationship.update({ where: { id: existing.id }, data: { endedAt: null, reason, establishedById: ctx.userId } });
      else await tx.careRelationship.create({ data: { patientId, organizationId, reason, establishedById: ctx.userId } });
      await this.audit.log(ctx, { action: 'CARE_RELATIONSHIP_ESTABLISHED', patientId, metadata: { method, reasonLength: reason.length } }, tx);
    });
    return { ok: true, existing: false };
  }

  async flagDuplicate(ctx: AuthContext, patientId: string, otherPatientId: string, reason: string) {
    if (patientId === otherPatientId) throw badRequest('SAME_PATIENT', 'Cannot flag a patient as a duplicate of itself');
    await this.policy.assert(ctx, patientId, 'ADMINISTRATIVE');
    const flag = await this.prisma.duplicateFlag.create({ data: { patientAId: patientId, patientBId: otherPatientId, score: 0, reason, flaggedById: ctx.userId } });
    await this.audit.log(ctx, { action: 'DUPLICATE_FLAGGED', patientId, resourceType: 'DuplicateFlag', resourceId: flag.id });
    return flag;
  }

  async listDuplicateFlags(ctx: AuthContext) {
    const flags = await this.prisma.duplicateFlag.findMany({ where: { status: 'OPEN' }, orderBy: { createdAt: 'desc' }, take: 50 });
    const ids = [...new Set(flags.flatMap((f) => [f.patientAId, f.patientBId]))];
    const patients = await this.prisma.patient.findMany({ where: { id: { in: ids } } });
    const pm = new Map(patients.map((p) => [p.id, toIdentity(p)]));
    await this.audit.log(ctx, { action: 'DUPLICATE_FLAGS_VIEWED' });
    return flags.map((f) => ({ ...f, patientA: pm.get(f.patientAId), patientB: pm.get(f.patientBId) }));
  }

  /**
   * Identity reconciliation is a reviewed, audited decision. Merging marks the duplicate as
   * MERGED (pointing at the survivor) and moves credentials; clinical rows keep their original
   * patient id and provenance so the merge can be reviewed and, if needed, reversed.
   */
  async resolveDuplicate(ctx: AuthContext, flagId: string, decision: 'CONFIRMED_DIFFERENT' | 'MERGED', survivorId: string | undefined, note: string) {
    const flag = await this.prisma.duplicateFlag.findUnique({ where: { id: flagId } });
    if (!flag || flag.status !== 'OPEN') throw notFound('FLAG_NOT_FOUND');
    await this.prisma.$transaction(async (tx) => {
      if (decision === 'MERGED') {
        if (!survivorId || ![flag.patientAId, flag.patientBId].includes(survivorId)) throw badRequest('SURVIVOR_REQUIRED', 'Choose which Medical ID survives');
        const mergedId = survivorId === flag.patientAId ? flag.patientBId : flag.patientAId;
        await tx.patient.update({ where: { id: mergedId }, data: { status: 'MERGED', mergedIntoId: survivorId } });
        await tx.nfcCard.updateMany({ where: { patientId: mergedId, status: 'ACTIVE' }, data: { status: 'REVOKED', revokedAt: new Date(), revokedById: ctx.userId, revokeReason: 'IDENTITY_MERGED' } });
        await tx.qrCredential.updateMany({ where: { patientId: mergedId, revokedAt: null }, data: { revokedAt: new Date() } });
        await this.audit.log(ctx, { action: 'IDENTITY_MERGED', patientId: survivorId, metadata: { mergedPatientId: mergedId, flagId } }, tx);
      } else {
        await this.audit.log(ctx, { action: 'DUPLICATE_DISMISSED', patientId: flag.patientAId, metadata: { flagId } }, tx);
      }
      await tx.duplicateFlag.update({ where: { id: flagId }, data: { status: decision, resolvedById: ctx.userId, resolvedAt: new Date(), resolutionNote: note } });
    });
    return { ok: true };
  }
}

export function strip(a: PatientAccess) {
  return { allowed: a.allowed, level: a.level, basis: a.basis, canEstablishCare: a.canEstablishCare, emergencySessionId: a.emergencySessionId ?? null };
}
