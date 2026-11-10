import { Body, Controller, Get, HttpCode, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { NfcCard } from '@prisma/client';
import type { IdentificationResult } from '@s7etna/shared-types';
import { CREDENTIAL_PREFIX, PERMISSIONS } from '@s7etna/shared-types';
import { isValidMedicalId, normalizeMedicalId, parseCredential } from '@s7etna/validation';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, Ctx, forbidden, notFound, RequirePermissions } from '../common/common';
import { generateCardSerial, hmac, randomToken } from '../common/crypto';
import { loadConfig } from '../config/config';
import { NotificationsService } from '../notifications/notifications';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { strip, toIdentity } from '../patients/patients.service';

/* ───────────────────────── Service ───────────────────────── */

const publicCard = (c: NfcCard) => ({
  id: c.id, serial: c.serial, status: c.status, issuedAt: c.issuedAt, activatedAt: c.activatedAt, revokedAt: c.revokedAt,
  revokeReason: c.revokeReason, lastUsedAt: c.lastUsedAt, simulated: c.simulated,
});

const publicRequest = (r: { id: string; reason: string; note: string | null; status: string; createdAt: Date; fulfilledAt: Date | null; fulfilledCardId: string | null }) => ({
  id: r.id, reason: r.reason, note: r.note, status: r.status, createdAt: r.createdAt, fulfilledAt: r.fulfilledAt, fulfilledCardId: r.fulfilledCardId,
});

/**
 * Identification ≠ authorization. A credential (NFC token, QR token or Medical ID) only tells
 * the server *who* the patient is; the access policy then decides what the authenticated
 * professional may see. Tokens are 256-bit random values; only their HMAC is stored, so
 * neither the card nor a database dump reveals anything about the patient.
 */
@Injectable()
export class IdentityService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policy: AccessPolicyService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private hashToken(kind: 'NFC' | 'QR', token: string) {
    return hmac(loadConfig().identityPepper, `${kind}:${token}`);
  }

  /* ---- NFC ---- */

  async issueCard(ctx: AuthContext, patientId: string, simulated: boolean, requireActivation = false) {
    await this.policy.assert(ctx, patientId, 'ADMINISTRATIVE');
    const active = await this.prisma.nfcCard.findFirst({ where: { patientId, status: 'ACTIVE' } });
    if (active) throw badRequest('ACTIVE_CARD_EXISTS', 'The patient already has an active card — use replacement instead');
    const token = randomToken(32);
    const card = await this.prisma.$transaction(async (tx) => {
      await this.supersedePending(tx, patientId, ctx.userId);
      const c = await tx.nfcCard.create({
        data: {
          patientId, serial: generateCardSerial(), tokenHash: this.hashToken('NFC', token), status: requireActivation ? 'PENDING' : 'ACTIVE',
          issuedById: ctx.userId, issuedAtHospitalId: ctx.hospitalId, activatedAt: requireActivation ? null : new Date(), simulated,
        },
      });
      await this.fulfilRequests(tx, patientId, c.id);
      await this.audit.log(ctx, { action: 'NFC_CARD_ISSUED', resourceType: 'NfcCard', resourceId: c.id, patientId, metadata: { simulated, requireActivation } }, tx);
      await this.notifyPatient(tx, patientId, requireActivation ? 'Nouvelle carte à activer' : 'Nouvelle carte S7ETNA', requireActivation ? 'Une carte S7ETNA vous a été remise. Activez-la dans l’application en l’approchant de votre téléphone.' : 'Une carte S7ETNA active a été associée à votre Medical ID.');
      return c;
    });
    // The raw token is returned exactly once, to be written to the card's NDEF record.
    return { card: publicCard(card), ndefPayload: `${CREDENTIAL_PREFIX.NFC}${token}` };
  }

  async listCards(ctx: AuthContext, patientId: string) {
    await this.policy.assert(ctx, patientId, ctx.role === 'PATIENT' ? 'SELF_OR_CLINICAL' : 'ADMINISTRATIVE');
    const cards = await this.prisma.nfcCard.findMany({ where: { patientId }, orderBy: { issuedAt: 'desc' } });
    return cards.map(publicCard);
  }

  async revokeCard(ctx: AuthContext, cardId: string, status: 'REVOKED' | 'LOST', reason: string) {
    const card = await this.prisma.nfcCard.findUnique({ where: { id: cardId } });
    if (!card) throw notFound('CARD_NOT_FOUND');
    if (ctx.role === 'PATIENT') {
      if (card.patientId !== ctx.patientId) throw notFound('CARD_NOT_FOUND');
    } else await this.policy.assert(ctx, card.patientId, 'ADMINISTRATIVE');
    if (card.status !== 'ACTIVE') throw badRequest('CARD_NOT_ACTIVE', 'Card is not active');
    const updated = await this.prisma.$transaction(async (tx) => {
      const c = await tx.nfcCard.update({ where: { id: cardId }, data: { status, revokedAt: new Date(), revokedById: ctx.userId, revokeReason: reason } });
      await this.audit.log(ctx, { action: status === 'LOST' ? 'NFC_CARD_REPORTED_LOST' : 'NFC_CARD_REVOKED', resourceType: 'NfcCard', resourceId: cardId, patientId: card.patientId }, tx);
      return c;
    });
    return publicCard(updated);
  }

  /** Replacement revokes the old card and issues a new token — the Medical ID and record never change. */
  async replaceCard(ctx: AuthContext, cardId: string, simulated: boolean, requireActivation = false) {
    const old = await this.prisma.nfcCard.findUnique({ where: { id: cardId } });
    if (!old) throw notFound('CARD_NOT_FOUND');
    await this.policy.assert(ctx, old.patientId, 'ADMINISTRATIVE');
    const token = randomToken(32);
    if (old.replacedById) throw badRequest('CARD_ALREADY_REPLACED', 'This card has already been replaced');
    const fresh = await this.prisma.$transaction(async (tx) => {
      // Retire the old card first: at most one ACTIVE card per patient (partial unique index).
      await tx.nfcCard.update({
        where: { id: old.id },
        data: { status: old.status === 'ACTIVE' ? 'REPLACED' : old.status, revokedAt: old.revokedAt ?? new Date(), revokedById: old.revokedById ?? ctx.userId },
      });
      await this.supersedePending(tx, old.patientId, ctx.userId, old.id);
      const c = await tx.nfcCard.create({
        data: {
          patientId: old.patientId, serial: generateCardSerial(), tokenHash: this.hashToken('NFC', token), status: requireActivation ? 'PENDING' : 'ACTIVE',
          issuedById: ctx.userId, issuedAtHospitalId: ctx.hospitalId, activatedAt: requireActivation ? null : new Date(), simulated,
        },
      });
      await tx.nfcCard.update({ where: { id: old.id }, data: { replacedById: c.id } });
      await this.fulfilRequests(tx, old.patientId, c.id);
      await this.audit.log(ctx, { action: 'NFC_CARD_REPLACED', resourceType: 'NfcCard', resourceId: c.id, patientId: old.patientId, metadata: { previousCardId: old.id, requireActivation } }, tx);
      await this.notifyPatient(tx, old.patientId, 'Carte S7ETNA remplacée', requireActivation ? 'Votre ancienne carte ne fonctionne plus. Activez la nouvelle dans l’application.' : 'Votre ancienne carte ne fonctionne plus ; la nouvelle est active.');
      return c;
    });
    return { card: publicCard(fresh), ndefPayload: `${CREDENTIAL_PREFIX.NFC}${token}` };
  }

  /* ---- NFC: patient self-service ---- */

  /** The patient's cards (all states) and open replacement requests. Never returns tokens. */
  async myCards(ctx: AuthContext) {
    const patientId = this.selfPatient(ctx);
    const [cards, requests] = await Promise.all([
      this.prisma.nfcCard.findMany({ where: { patientId }, orderBy: { issuedAt: 'desc' } }),
      this.prisma.nfcCardRequest.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' }, take: 10 }),
    ]);
    return { cards: cards.map(publicCard), requests: requests.map(publicRequest) };
  }

  /**
   * Activation by possession: the patient taps the card on their own phone; the app sends the
   * token it read. Only a PENDING card belonging to this patient can be activated. Any other
   * outcome returns the same uniform error, so the endpoint cannot be used to probe cards.
   */
  async activateMyCard(ctx: AuthContext, credential: string) {
    const patientId = this.selfPatient(ctx);
    const parsed = parseCredential(credential);
    const card = parsed?.kind === 'NFC' ? await this.prisma.nfcCard.findUnique({ where: { tokenHash: this.hashToken('NFC', parsed.token) } }) : null;
    if (!card || card.patientId !== patientId || card.status !== 'PENDING') {
      await this.audit.log(ctx, { action: 'NFC_CARD_ACTIVATION_FAILED', outcome: 'DENIED', patientId, metadata: { reason: !card ? 'UNKNOWN' : card.patientId !== patientId ? 'OTHER_PATIENT' : `CARD_${card.status}` } });
      throw notFound('CARD_NOT_ACTIVATABLE', 'This card cannot be activated on your account');
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      // At most one ACTIVE card per patient: a card still active is retired as replaced.
      const previous = await tx.nfcCard.findFirst({ where: { patientId, status: 'ACTIVE' } });
      if (previous) await tx.nfcCard.update({ where: { id: previous.id }, data: { status: 'REPLACED', revokedAt: new Date(), revokedById: ctx.userId, replacedById: card.id } });
      const c = await tx.nfcCard.update({ where: { id: card.id }, data: { status: 'ACTIVE', activatedAt: new Date() } });
      await this.audit.log(ctx, { action: 'NFC_CARD_ACTIVATED', resourceType: 'NfcCard', resourceId: c.id, patientId, metadata: { replacedCardId: previous?.id ?? null } }, tx);
      return c;
    });
    return publicCard(updated);
  }

  async requestCard(ctx: AuthContext, reason: string, note?: string) {
    const patientId = this.selfPatient(ctx);
    const open = await this.prisma.nfcCardRequest.findFirst({ where: { patientId, status: 'OPEN' } });
    if (open) throw badRequest('REQUEST_ALREADY_OPEN', 'A card request is already open');
    const r = await this.prisma.$transaction(async (tx) => {
      const row = await tx.nfcCardRequest.create({ data: { patientId, reason, note: note || null } });
      await this.audit.log(ctx, { action: 'NFC_CARD_REQUESTED', resourceType: 'NfcCardRequest', resourceId: row.id, patientId, metadata: { reason } }, tx);
      return row;
    });
    return publicRequest(r);
  }

  async cancelRequest(ctx: AuthContext, id: string) {
    const patientId = this.selfPatient(ctx);
    const r = await this.prisma.nfcCardRequest.findUnique({ where: { id } });
    if (!r || r.patientId !== patientId) throw notFound('REQUEST_NOT_FOUND');
    if (r.status !== 'OPEN') throw badRequest('REQUEST_NOT_OPEN', 'This request is no longer open');
    const row = await this.prisma.nfcCardRequest.update({ where: { id }, data: { status: 'CANCELLED' } });
    await this.audit.log(ctx, { action: 'NFC_CARD_REQUEST_CANCELLED', resourceType: 'NfcCardRequest', resourceId: id, patientId });
    return publicRequest(row);
  }

  /** Staff view of a patient's open card requests (reception). */
  async listRequests(ctx: AuthContext, patientId: string) {
    await this.policy.assert(ctx, patientId, 'ADMINISTRATIVE');
    const rows = await this.prisma.nfcCardRequest.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' }, take: 10 });
    return rows.map(publicRequest);
  }

  private selfPatient(ctx: AuthContext): string {
    if (ctx.role !== 'PATIENT' || !ctx.patientId) throw forbidden('PATIENT_ONLY');
    return ctx.patientId;
  }

  /** A newer card supersedes any card still waiting for activation. */
  private async supersedePending(tx: Tx, patientId: string, actorId: string, exceptId?: string) {
    await tx.nfcCard.updateMany({
      where: { patientId, status: 'PENDING', ...(exceptId ? { id: { not: exceptId } } : {}) },
      data: { status: 'REVOKED', revokedAt: new Date(), revokedById: actorId, revokeReason: 'Superseded by a newer card' },
    });
  }

  private async fulfilRequests(tx: Tx, patientId: string, cardId: string) {
    await tx.nfcCardRequest.updateMany({ where: { patientId, status: 'OPEN' }, data: { status: 'FULFILLED', fulfilledAt: new Date(), fulfilledCardId: cardId } });
  }

  private async notifyPatient(tx: Tx, patientId: string, title: string, body: string) {
    const userId = await this.notifications.patientUserId(patientId, tx);
    if (userId) await this.notifications.create({ userId, kind: 'SECURITY', title, body, patientId }, tx);
  }

  /* ---- QR ---- */

  async issueQr(ctx: AuthContext) {
    if (ctx.role !== 'PATIENT' || !ctx.patientId) throw forbidden('PATIENT_ONLY');
    const ttl = loadConfig().qrTtlSeconds;
    const token = randomToken(32);
    const expiresAt = new Date(Date.now() + ttl * 1000);
    await this.prisma.$transaction(async (tx) => {
      // Rotation: issuing a new code retires previous unexpired codes.
      await tx.qrCredential.updateMany({ where: { patientId: ctx.patientId!, revokedAt: null, expiresAt: { gt: new Date() } }, data: { revokedAt: new Date() } });
      await tx.qrCredential.create({ data: { patientId: ctx.patientId!, tokenHash: this.hashToken('QR', token), expiresAt } });
    });
    return { payload: `${CREDENTIAL_PREFIX.QR}${token}`, expiresAt: expiresAt.toISOString(), ttlSeconds: ttl };
  }

  async revokeAllQr(ctx: AuthContext) {
    if (ctx.role !== 'PATIENT' || !ctx.patientId) throw forbidden('PATIENT_ONLY');
    const r = await this.prisma.qrCredential.updateMany({ where: { patientId: ctx.patientId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log(ctx, { action: 'QR_CREDENTIALS_REVOKED', patientId: ctx.patientId, metadata: { count: r.count } });
    return { revoked: r.count };
  }

  /* ---- Resolution ---- */

  async resolve(ctx: AuthContext, input: { credential?: string; medicalId?: string }): Promise<IdentificationResult> {
    const cfg = loadConfig();
    let patientId: string | null = null;
    let method: IdentificationResult['method'];

    if (input.credential) {
      const parsed = parseCredential(input.credential);
      if (!parsed) return this.unrecognised(ctx, 'MALFORMED');
      method = parsed.kind;
      if (parsed.kind === 'NFC') {
        const card = await this.prisma.nfcCard.findUnique({ where: { tokenHash: this.hashToken('NFC', parsed.token) } });
        if (!card || card.status !== 'ACTIVE') return this.unrecognised(ctx, card ? `CARD_${card.status}` : 'UNKNOWN_NFC', card?.patientId);
        await this.prisma.nfcCard.update({ where: { id: card.id }, data: { lastUsedAt: new Date() } });
        patientId = card.patientId;
      } else {
        const qr = await this.prisma.qrCredential.findUnique({ where: { tokenHash: this.hashToken('QR', parsed.token) } });
        if (!qr || qr.revokedAt || qr.expiresAt < new Date()) return this.unrecognised(ctx, qr ? 'QR_EXPIRED_OR_REVOKED' : 'UNKNOWN_QR', qr?.patientId);
        await this.prisma.qrCredential.update({ where: { id: qr.id }, data: { usedCount: { increment: 1 } } });
        patientId = qr.patientId;
      }
    } else if (input.medicalId) {
      method = 'MEDICAL_ID';
      const id = normalizeMedicalId(input.medicalId);
      if (!isValidMedicalId(id, cfg.medicalIdPrefix, cfg.medicalIdCountry)) return this.unrecognised(ctx, 'INVALID_MEDICAL_ID');
      const p = await this.prisma.patient.findUnique({ where: { medicalId: id } });
      if (!p) return this.unrecognised(ctx, 'UNKNOWN_MEDICAL_ID');
      patientId = p.id;
    } else throw badRequest('CREDENTIAL_REQUIRED', 'Provide a credential or a Medical ID');

    let patient = await this.prisma.patient.findUniqueOrThrow({ where: { id: patientId } });
    if (patient.status === 'MERGED' && patient.mergedIntoId) patient = await this.prisma.patient.findUniqueOrThrow({ where: { id: patient.mergedIntoId } });
    const access = await this.policy.evaluate(ctx, patient.id);
    await this.audit.log(ctx, {
      action: method === 'QR' ? 'PATIENT_IDENTIFIED_QR' : method === 'NFC' ? 'PATIENT_IDENTIFIED_NFC' : 'PATIENT_IDENTIFIED_MEDICAL_ID',
      patientId: patient.id, metadata: { accessLevel: access.level },
    });
    return { patient: toIdentity(patient), method, access: strip(access) };
  }

  /** Uniform failure: no hint whether a token exists, is revoked, or expired (anti-enumeration). */
  private async unrecognised(ctx: AuthContext, reason: string, patientId?: string | null): Promise<never> {
    await this.audit.log(ctx, { action: 'IDENTIFICATION_FAILED', outcome: 'DENIED', patientId: patientId ?? null, metadata: { reason } });
    throw notFound('CREDENTIAL_NOT_RECOGNISED', 'Credential not recognised');
  }
}

/* ───────────────────────── DTOs ───────────────────────── */

class ResolveDto {
  @ApiPropertyOptional({ description: 'Raw NFC NDEF text or QR payload (s7n:1:… / s7q:1:…)' }) @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(200) credential?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Length(10, 30) medicalId?: string;
}
class IssueCardDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional({ description: 'Card written in NFC simulation mode (no physical card)' }) @IsOptional() @IsBoolean() simulated?: boolean;
  @ApiPropertyOptional({ description: 'Card stays PENDING until the patient activates it by tapping it on their phone' }) @IsOptional() @IsBoolean() requireActivation?: boolean;
}
class ActivateDto {
  @ApiProperty({ description: 'NDEF text read from the card (s7n:1:…)' }) @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(200) credential: string;
}
const REQUEST_REASONS = ['LOST', 'DAMAGED', 'NOT_RECEIVED', 'OTHER'] as const;
class CardRequestDto {
  @ApiProperty({ enum: REQUEST_REASONS }) @IsIn(REQUEST_REASONS) reason: (typeof REQUEST_REASONS)[number];
  @ApiPropertyOptional() @IsOptional() @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value)) @IsString() @MaxLength(300) note?: string;
}
class RevokeDto {
  @ApiProperty() @IsString() @Length(3, 300) reason: string;
}
class ReplaceDto {
  @ApiPropertyOptional() @IsOptional() @IsBoolean() simulated?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() requireActivation?: boolean;
}

/* ───────────────────────── Controllers ───────────────────────── */

@ApiTags('patient-identity')
@ApiBearerAuth()
@Controller('patient-identity')
export class PatientIdentityController {
  constructor(private readonly identity: IdentityService) {}

  /** The single identification entry point for desktop, mobile, NFC readers and QR scanners. */
  @Post('resolve')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.PATIENT_IDENTIFY)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  resolve(@Ctx() ctx: AuthContext, @Body() dto: ResolveDto) {
    return this.identity.resolve(ctx, dto);
  }
}

@ApiTags('nfc')
@ApiBearerAuth()
@Controller('nfc')
export class NfcController {
  constructor(private readonly identity: IdentityService) {}

  @Get('patients/:patientId/cards')
  list(@Ctx() ctx: AuthContext, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.identity.listCards(ctx, patientId);
  }

  @Get('patients/:patientId/requests')
  @RequirePermissions(PERMISSIONS.NFC_ISSUE)
  requests(@Ctx() ctx: AuthContext, @Param('patientId', ParseUUIDPipe) patientId: string) {
    return this.identity.listRequests(ctx, patientId);
  }

  @Post('cards')
  @RequirePermissions(PERMISSIONS.NFC_ISSUE)
  issue(@Ctx() ctx: AuthContext, @Body() dto: IssueCardDto) {
    return this.identity.issueCard(ctx, dto.patientId, !!dto.simulated, !!dto.requireActivation);
  }

  @Post('cards/:id/revoke')
  @HttpCode(200)
  @RequirePermissions(PERMISSIONS.NFC_REVOKE)
  revoke(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RevokeDto) {
    return this.identity.revokeCard(ctx, id, 'REVOKED', dto.reason);
  }

  /** Available to reception and to the patient for their own card. */
  @Post('cards/:id/report-lost')
  @HttpCode(200)
  reportLost(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    if (ctx.role !== 'PATIENT' && !ctx.permissions.includes(PERMISSIONS.NFC_REVOKE)) throw forbidden('PERMISSION_DENIED');
    return this.identity.revokeCard(ctx, id, 'LOST', 'Reported lost');
  }

  @Post('cards/:id/replace')
  @RequirePermissions(PERMISSIONS.NFC_ISSUE)
  replace(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReplaceDto) {
    return this.identity.replaceCard(ctx, id, !!dto.simulated, !!dto.requireActivation);
  }
}

/** The patient's own cards: status, activation by tap, loss reports (via /nfc/cards/:id/report-lost) and replacement requests. */
@ApiTags('nfc')
@ApiBearerAuth()
@Controller('me/nfc')
export class MyNfcController {
  constructor(private readonly identity: IdentityService) {}

  @Get() @RequirePermissions(PERMISSIONS.SELF_READ)
  mine(@Ctx() ctx: AuthContext) { return this.identity.myCards(ctx); }

  @Post('activate') @HttpCode(200) @RequirePermissions(PERMISSIONS.SELF_MANAGE) @Throttle({ default: { limit: 10, ttl: 60000 } })
  activate(@Ctx() ctx: AuthContext, @Body() dto: ActivateDto) { return this.identity.activateMyCard(ctx, dto.credential); }

  @Post('requests') @RequirePermissions(PERMISSIONS.SELF_MANAGE)
  request(@Ctx() ctx: AuthContext, @Body() dto: CardRequestDto) { return this.identity.requestCard(ctx, dto.reason, dto.note); }

  @Post('requests/:id/cancel') @HttpCode(200) @RequirePermissions(PERMISSIONS.SELF_MANAGE)
  cancel(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.identity.cancelRequest(ctx, id); }
}

@ApiTags('qr')
@ApiBearerAuth()
@Controller('qr')
export class QrController {
  constructor(private readonly identity: IdentityService) {}

  @Post('credentials')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  issue(@Ctx() ctx: AuthContext) {
    return this.identity.issueQr(ctx);
  }

  @Post('credentials/revoke-all')
  @HttpCode(200)
  revokeAll(@Ctx() ctx: AuthContext) {
    return this.identity.revokeAllQr(ctx);
  }
}
