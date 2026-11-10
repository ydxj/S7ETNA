import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TimelineEvent, TimelineEventType } from '@s7etna/shared-types';
import { PatientAccess } from '../access/access-policy.service';
import { AuthContext } from '../common/common';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface NewTimelineEvent {
  patientId: string;
  type: TimelineEventType;
  occurredAt?: Date;
  resourceType: string;
  resourceId: string;
  summary: string;
  details?: Record<string, unknown>;
  status?: string;
  sensitivity?: 'CLINICAL' | 'ADMINISTRATIVE';
  organizationId?: string;
  hospitalId?: string | null;
}

/**
 * Timeline events are written in the same transaction as the clinical record they describe,
 * so the chronology can never disagree with the record. After commit, subscribers to the
 * patient's room (desktop and mobile) receive a lightweight "refresh" signal.
 */
@Injectable()
export class TimelineService {
  constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeGateway) {}

  async record(tx: Tx, ctx: AuthContext, e: NewTimelineEvent) {
    const organizationId = e.organizationId ?? ctx.organizationId;
    if (!organizationId) throw new Error('Timeline event requires an organization');
    const ev = await tx.timelineEvent.create({
      data: {
        patientId: e.patientId,
        type: e.type,
        occurredAt: e.occurredAt ?? new Date(),
        organizationId,
        hospitalId: e.hospitalId === undefined ? ctx.hospitalId : e.hospitalId,
        actorId: ctx.userId,
        resourceType: e.resourceType,
        resourceId: e.resourceId,
        summary: e.summary,
        details: (e.details ?? {}) as Prisma.InputJsonValue,
        status: e.status ?? 'ACTIVE',
        sensitivity: e.sensitivity ?? 'CLINICAL',
      },
    });
    return ev;
  }

  /** Call after the transaction commits. */
  notifyChanged(patientId: string, type: string) {
    this.realtime.emitPatientChanged(patientId, type);
  }

  async list(access: PatientAccess, patientId: string, opts: { limit?: number; before?: Date; types?: readonly string[] } = {}): Promise<TimelineEvent[]> {
    const where: Prisma.TimelineEventWhereInput = {
      patientId,
      ...(access.visibleOrgIds ? { organizationId: { in: access.visibleOrgIds } } : {}),
      ...(access.level === 'ADMINISTRATIVE' ? { sensitivity: 'ADMINISTRATIVE' } : {}),
      ...(opts.before ? { occurredAt: { lt: opts.before } } : {}),
      ...(opts.types?.length ? { type: { in: [...opts.types] } } : {}),
    };
    const rows = await this.prisma.timelineEvent.findMany({
      where,
      orderBy: [{ occurredAt: 'desc' }, { recordedAt: 'desc' }],
      take: Math.min(opts.limit ?? 100, 500),
    });
    return this.hydrate(rows);
  }

  async hydrate(rows: Prisma.TimelineEventGetPayload<object>[]): Promise<TimelineEvent[]> {
    const orgIds = [...new Set(rows.map((r) => r.organizationId))];
    const hospIds = [...new Set(rows.map((r) => r.hospitalId).filter(Boolean))] as string[];
    const actorIds = [...new Set(rows.map((r) => r.actorId).filter(Boolean))] as string[];
    const [orgs, hosps, actors] = await Promise.all([
      this.prisma.organization.findMany({ where: { id: { in: orgIds } }, select: { id: true, name: true } }),
      this.prisma.hospital.findMany({ where: { id: { in: hospIds } }, select: { id: true, name: true, city: true } }),
      this.prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, displayName: true, roles: { select: { role: true } } } }),
    ]);
    const om = new Map(orgs.map((o) => [o.id, o]));
    const hm = new Map(hosps.map((h) => [h.id, h]));
    const am = new Map(actors.map((a) => [a.id, a]));
    return rows.map((r) => {
      const actor = r.actorId ? am.get(r.actorId) : undefined;
      return {
        id: r.id,
        type: r.type as TimelineEventType,
        occurredAt: r.occurredAt.toISOString(),
        recordedAt: r.recordedAt.toISOString(),
        status: r.status,
        summary: r.summary,
        details: r.details as Record<string, unknown>,
        resourceType: r.resourceType,
        resourceId: r.resourceId,
        organization: om.get(r.organizationId) ?? { id: r.organizationId, name: '—' },
        hospital: r.hospitalId ? hm.get(r.hospitalId) ?? null : null,
        actor: actor ? { id: actor.id, displayName: actor.displayName, role: actor.roles[0]?.role ?? 'DOCTOR' } : null,
      };
    });
  }
}
