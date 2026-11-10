import { HttpException, HttpStatus, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthTokens, Role, SessionUser } from '@s7etna/shared-types';
import { isStrongPassword, PASSWORD_POLICY } from '@s7etna/validation';
import { randomUUID } from 'crypto';
import { AuditService } from '../audit/audit.service';
import { AuthContext, badRequest, forbidden } from '../common/common';
import { DUMMY_PASSWORD_HASH, hashPassword, randomToken, sha256, verifyPassword } from '../common/crypto';
import { loadConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { AuthContextResolver } from './context-resolver.service';

const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

interface ClientInfo {
  ip?: string;
  userAgent?: string;
  deviceId?: string;
  deviceName?: string;
  correlationId?: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger('Auth');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly audit: AuditService,
    private readonly resolver: AuthContextResolver,
    private readonly realtime: RealtimeGateway,
  ) {}

  async login(email: string, password: string, client: ClientInfo): Promise<AuthTokens> {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() }, include: { roles: true } });
    const auditCtx = { ip: client.ip, correlationId: client.correlationId };

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      await verifyPassword(password, DUMMY_PASSWORD_HASH);
      await this.audit.log({ ...auditCtx, userId: user.id }, { action: 'LOGIN_FAILED', outcome: 'DENIED', metadata: { reason: 'LOCKED' } });
      throw new HttpException({ message: 'Account temporarily locked', code: 'ACCOUNT_LOCKED' }, HttpStatus.LOCKED);
    }

    const valid = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!user || !valid || user.status === 'DISABLED') {
      if (user) {
        const failed = user.failedLoginCount + 1;
        await this.prisma.user.update({
          where: { id: user.id },
          data: { failedLoginCount: failed >= MAX_FAILED ? 0 : failed, lockedUntil: failed >= MAX_FAILED ? new Date(Date.now() + LOCK_MINUTES * 60000) : null },
        });
      }
      await this.audit.log({ ...auditCtx, userId: user?.id }, { action: 'LOGIN_FAILED', outcome: 'DENIED', metadata: { knownAccount: !!user } });
      throw new UnauthorizedException({ message: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }
    return this.completeLogin(user.id, client, 'LOGIN_SUCCESS');
  }

  async demoLogin(username: string, client: ClientInfo): Promise<AuthTokens> {
    if (!loadConfig().demoMode) throw forbidden('DEMO_DISABLED', 'Demo login is disabled');
    const user = await this.prisma.user.findUnique({ where: { demoUsername: username } });
    if (!user?.isDemo) throw new UnauthorizedException({ message: 'Unknown demo account', code: 'INVALID_CREDENTIALS' });
    return this.completeLogin(user.id, client, 'DEMO_LOGIN');
  }

  private async completeLogin(userId: string, client: ClientInfo, action: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: { roles: true, memberships: { where: { active: true }, orderBy: { createdAt: 'asc' } } },
    });
    const isPatient = user.roles.some((r) => r.role === 'PATIENT');
    const membership = user.memberships[0];
    let role: Role;
    if (membership) role = membership.role as Role;
    else if (user.roles.some((r) => r.role === 'PLATFORM_ADMIN')) role = 'PLATFORM_ADMIN';
    else if (isPatient) role = 'PATIENT';
    else throw forbidden('NO_ACTIVE_ROLE', 'No active role for this account');

    const deviceId = await this.registerDevice(user.id, client);
    await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() } });
    const tokens = await this.issueTokens(user.id, role, role === 'PATIENT' || role === 'PLATFORM_ADMIN' ? null : membership?.id ?? null, randomUUID(), deviceId, client.userAgent);
    await this.audit.log(
      { userId: user.id, role, organizationId: tokens.user.membership?.organizationId ?? null, hospitalId: tokens.user.membership?.hospitalId ?? null, ip: client.ip, correlationId: client.correlationId },
      { action, metadata: { device: deviceId ? 'registered' : 'none' } },
    );
    return tokens;
  }

  private async registerDevice(userId: string, client: ClientInfo): Promise<string | null> {
    if (!client.deviceId) return null;
    if (!/^[A-Za-z0-9-]{8,64}$/.test(client.deviceId)) throw badRequest('INVALID_DEVICE', 'Invalid device identifier');
    const existing = await this.prisma.device.findUnique({ where: { userId_clientDeviceId: { userId, clientDeviceId: client.deviceId } } });
    if (existing?.revokedAt) throw forbidden('DEVICE_REVOKED', 'This device has been revoked for this account');
    const platform = /android/i.test(client.userAgent ?? '') ? 'android' : /iphone|ios/i.test(client.userAgent ?? '') ? 'ios' : /electron|desktop/i.test(client.userAgent ?? '') ? 'desktop' : 'unknown';
    const d = await this.prisma.device.upsert({
      where: { userId_clientDeviceId: { userId, clientDeviceId: client.deviceId } },
      create: { userId, clientDeviceId: client.deviceId, name: (client.deviceName ?? 'Device').slice(0, 80), platform },
      update: { lastSeenAt: new Date(), name: client.deviceName?.slice(0, 80) ?? existing?.name },
    });
    return d.id;
  }

  async issueTokens(userId: string, role: Role, membershipId: string | null, familyId: string, deviceId: string | null, userAgent?: string): Promise<AuthTokens> {
    const cfg = loadConfig();
    const accessToken = await this.jwt.signAsync(
      { sub: userId, role, mid: membershipId, fam: familyId, typ: 'access' },
      { secret: cfg.jwtAccessSecret, expiresIn: cfg.accessTtlSeconds },
    );
    const refreshToken = randomToken(48);
    await this.prisma.refreshToken.create({
      data: {
        userId, familyId, membershipId, deviceId,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + cfg.refreshTtlDays * 86400000),
        userAgent: userAgent?.slice(0, 200),
      },
    });
    return {
      accessToken,
      refreshToken,
      accessTokenExpiresAt: new Date(Date.now() + cfg.accessTtlSeconds * 1000).toISOString(),
      user: await this.sessionUser(userId, role, membershipId),
    };
  }

  /**
   * Refresh-token rotation with reuse detection: presenting an already-rotated token means it
   * was stolen or replayed, so the entire session family is revoked.
   */
  async refresh(refreshToken: string, client: ClientInfo): Promise<AuthTokens> {
    const row = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(refreshToken) } });
    if (!row) throw new UnauthorizedException({ message: 'Invalid session', code: 'SESSION_INVALID' });
    if (row.revokedAt || row.rotatedAt) {
      await this.prisma.refreshToken.updateMany({ where: { familyId: row.familyId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.log({ userId: row.userId, ip: client.ip, correlationId: client.correlationId }, { action: 'REFRESH_TOKEN_REUSE', outcome: 'DENIED', metadata: { family: row.familyId } });
      this.realtime.disconnectUser(row.userId);
      throw new UnauthorizedException({ message: 'Session revoked', code: 'SESSION_REVOKED' });
    }
    if (row.expiresAt < new Date()) throw new UnauthorizedException({ message: 'Session expired', code: 'SESSION_EXPIRED' });
    if (row.deviceId) {
      const device = await this.prisma.device.findUnique({ where: { id: row.deviceId } });
      if (device?.revokedAt) throw new UnauthorizedException({ message: 'Device revoked', code: 'DEVICE_REVOKED' });
      await this.prisma.device.update({ where: { id: row.deviceId }, data: { lastSeenAt: new Date() } });
    }
    const user = await this.prisma.user.findUnique({ where: { id: row.userId }, include: { roles: true } });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException({ message: 'Account unavailable', code: 'ACCOUNT_UNAVAILABLE' });

    // Atomic claim: only one concurrent refresh can rotate this token.
    const claimed = await this.prisma.refreshToken.updateMany({ where: { id: row.id, rotatedAt: null, revokedAt: null }, data: { rotatedAt: new Date() } });
    if (claimed.count !== 1) throw new UnauthorizedException({ message: 'Session invalid', code: 'SESSION_INVALID' });

    let role: Role;
    if (row.membershipId) {
      const m = await this.prisma.hospitalStaff.findUnique({ where: { id: row.membershipId } });
      if (!m?.active) throw new UnauthorizedException({ message: 'Membership inactive', code: 'MEMBERSHIP_INACTIVE' });
      role = m.role as Role;
    } else role = user.roles.some((r) => r.role === 'PLATFORM_ADMIN') ? 'PLATFORM_ADMIN' : 'PATIENT';
    return this.issueTokens(user.id, role, row.membershipId, row.familyId, row.deviceId, client.userAgent);
  }

  async logout(ctx: AuthContext) {
    await this.prisma.refreshToken.updateMany({ where: { familyId: ctx.sessionFamilyId, revokedAt: null }, data: { revokedAt: new Date() } });
    await this.audit.log(ctx, { action: 'LOGOUT' });
  }

  /** Short-lived proof of a fresh password check, required for particularly sensitive actions. */
  async reauthenticate(ctx: AuthContext, password: string): Promise<{ reauthToken: string; expiresInSeconds: number }> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.userId } });
    if (!(await verifyPassword(password, user.passwordHash))) {
      await this.audit.log(ctx, { action: 'REAUTH_FAILED', outcome: 'DENIED' });
      throw new UnauthorizedException({ message: 'Invalid credentials', code: 'INVALID_CREDENTIALS' });
    }
    const reauthToken = await this.jwt.signAsync({ sub: ctx.userId, fam: ctx.sessionFamilyId, typ: 'reauth' }, { secret: loadConfig().jwtAccessSecret, expiresIn: 300 });
    return { reauthToken, expiresInSeconds: 300 };
  }

  async verifyReauth(ctx: AuthContext, token: string | undefined): Promise<void> {
    if (!token) throw forbidden('REAUTH_REQUIRED', 'Please confirm your password to continue');
    try {
      const p = await this.jwt.verifyAsync<{ sub: string; fam: string; typ: string }>(token, { secret: loadConfig().jwtAccessSecret });
      if (p.typ !== 'reauth' || p.sub !== ctx.userId || p.fam !== ctx.sessionFamilyId) throw new Error('mismatch');
    } catch {
      throw forbidden('REAUTH_REQUIRED', 'Please confirm your password to continue');
    }
  }

  async requestPasswordReset(email: string, client: ClientInfo) {
    const user = await this.prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
    if (user && user.status !== 'DISABLED') {
      const token = randomToken(32);
      await this.prisma.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 30 * 60000) } });
      // Delivery adapter (email/SMS) is not configured in this environment; in development the
      // link is written to the server log only — never returned in the HTTP response.
      if (!loadConfig().isProduction) this.logger.warn(`[dev] password reset token for ${user.email}: ${token}`);
      await this.audit.log({ userId: user.id, ip: client.ip }, { action: 'PASSWORD_RESET_REQUESTED' });
    }
    return { ok: true }; // identical response whether or not the account exists
  }

  async confirmPasswordReset(token: string, newPassword: string, client: ClientInfo) {
    if (!isStrongPassword(newPassword)) throw badRequest('WEAK_PASSWORD', PASSWORD_POLICY.description);
    const row = await this.prisma.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
    if (!row || row.usedAt || row.expiresAt < new Date()) throw badRequest('RESET_TOKEN_INVALID', 'Invalid or expired reset link');
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.update({ where: { id: row.id }, data: { usedAt: new Date() } }),
      this.prisma.user.update({ where: { id: row.userId }, data: { passwordHash: await hashPassword(newPassword), failedLoginCount: 0, lockedUntil: null } }),
      this.prisma.refreshToken.updateMany({ where: { userId: row.userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    ]);
    await this.audit.log({ userId: row.userId, ip: client.ip }, { action: 'PASSWORD_RESET_COMPLETED' });
    return { ok: true };
  }

  async sessionUser(userId: string, role: Role, membershipId: string | null): Promise<SessionUser> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { patient: { select: { id: true, medicalId: true } } } });
    const m = membershipId
      ? await this.prisma.hospitalStaff.findUnique({ where: { id: membershipId }, include: { hospital: { include: { organization: true } }, department: true } })
      : null;
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role,
      permissions: this.resolver.permissionsFor(role),
      locale: user.locale,
      patientId: role === 'PATIENT' ? user.patient?.id ?? null : null,
      medicalId: role === 'PATIENT' ? user.patient?.medicalId ?? null : null,
      membership: m
        ? {
            id: m.id,
            organizationId: m.hospital.organizationId,
            organizationName: m.hospital.organization.name,
            hospitalId: m.hospitalId,
            hospitalName: m.hospital.name,
            hospitalCity: m.hospital.city,
            departmentId: m.departmentId,
            departmentName: m.department?.name ?? null,
          }
        : null,
    };
  }
}
