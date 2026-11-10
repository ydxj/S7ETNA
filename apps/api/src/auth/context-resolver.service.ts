import { Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import type { Permission, Role } from '@s7etna/shared-types';
import { ROLE_PERMISSIONS } from '@s7etna/shared-types';
import { AuthContext } from '../common/common';
import { PrismaService } from '../prisma/prisma.service';

export interface AccessTokenPayload {
  sub: string;
  role: Role;
  mid: string | null; // active hospital membership
  fam: string; // refresh-token family (session)
}

/**
 * Builds the request principal from a verified access token. The database is consulted on
 * every request so that disabled accounts, revoked sessions (logout), deactivated memberships
 * and suspended organisations take effect immediately rather than at token expiry.
 */
@Injectable()
export class AuthContextResolver implements OnModuleInit {
  private permissions = new Map<Role, Permission[]>();

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.reloadPermissions();
  }

  async reloadPermissions() {
    const rows = await this.prisma.rolePermission.findMany();
    const map = new Map<Role, Permission[]>();
    for (const r of rows) map.set(r.role as Role, [...(map.get(r.role as Role) ?? []), r.permissionCode as Permission]);
    // Fall back to the shared matrix if the table has not been seeded yet.
    this.permissions = map.size ? map : new Map(Object.entries(ROLE_PERMISSIONS) as [Role, Permission[]][]);
  }

  permissionsFor(role: Role): Permission[] {
    return this.permissions.get(role) ?? [];
  }

  async resolve(payload: AccessTokenPayload): Promise<AuthContext> {
    const [user, session] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: payload.sub },
        include: {
          roles: true,
          patient: { select: { id: true } },
          memberships: {
            where: { id: payload.mid ?? '00000000-0000-0000-0000-000000000000', active: true },
            include: { hospital: { select: { organizationId: true, status: true, organization: { select: { status: true } } } } },
          },
        },
      }),
      this.prisma.refreshToken.findFirst({ where: { familyId: payload.fam, revokedAt: null }, select: { id: true } }),
    ]);
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException({ message: 'Account unavailable', code: 'ACCOUNT_UNAVAILABLE' });
    if (!session) throw new UnauthorizedException({ message: 'Session ended', code: 'SESSION_REVOKED' });
    if (!user.roles.some((r) => r.role === payload.role)) throw new UnauthorizedException({ message: 'Role revoked', code: 'ROLE_REVOKED' });

    let membership: (typeof user.memberships)[number] | undefined;
    if (payload.mid) {
      membership = user.memberships?.[0];
      if (!membership || membership.role !== payload.role) throw new UnauthorizedException({ message: 'Membership inactive', code: 'MEMBERSHIP_INACTIVE' });
      if (membership.hospital.organization.status !== 'ACTIVE') throw new UnauthorizedException({ message: 'Organization suspended', code: 'ORG_SUSPENDED' });
      // A suspended or closed facility keeps its records but its staff can no longer work in it.
      if (membership.hospital.status === 'SUSPENDED' || membership.hospital.status === 'CLOSED') throw new UnauthorizedException({ message: 'Facility unavailable', code: 'HOSPITAL_UNAVAILABLE' });
    }

    return {
      userId: user.id,
      email: user.email,
      displayName: user.displayName,
      role: payload.role,
      permissions: this.permissionsFor(payload.role),
      sessionFamilyId: payload.fam,
      membershipId: membership?.id ?? null,
      organizationId: membership?.hospital.organizationId ?? null,
      hospitalId: membership?.hospitalId ?? null,
      departmentId: membership?.departmentId ?? null,
      emergencyCapable: membership?.emergencyCapable ?? false,
      patientId: payload.role === 'PATIENT' ? user.patient?.id ?? null : null,
    };
  }
}
