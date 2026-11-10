import { Controller, Get, Injectable, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { NotificationKind } from '@prisma/client';
import { AuthContext, Ctx } from '../common/common';
import { PrismaService, Tx } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

export interface NewNotification {
  userId: string;
  kind: NotificationKind;
  /** Must be lock-screen safe: no diagnoses, medications or results. */
  title: string;
  body: string;
  link?: string;
  patientId?: string;
}

/**
 * Role-aware, targeted notifications. Callers decide *who* (assigned care team, the patient,
 * the facility's admins) — there is deliberately no "notify all doctors" primitive.
 * Delivery: in-app + realtime now; push/email/SMS adapters plug in behind `deliver()`.
 */
@Injectable()
export class NotificationsService {
  constructor(private readonly prisma: PrismaService, private readonly realtime: RealtimeGateway) {}

  async create(n: NewNotification, tx?: Tx) {
    const db = tx ?? this.prisma;
    const pref = await db.notificationPreference.findUnique({ where: { userId_kind: { userId: n.userId, kind: n.kind } } });
    if (pref && !pref.inApp) return null;
    const row = await db.notification.create({ data: n });
    // Emitted immediately; clients re-fetch, so an emission for a rolled-back tx is harmless.
    this.realtime.emitToUser(n.userId, 'notification:new', { id: row.id, kind: row.kind, title: row.title });
    return row;
  }

  async notifyMany(userIds: string[], n: Omit<NewNotification, 'userId'>, tx?: Tx) {
    for (const userId of [...new Set(userIds)]) await this.create({ ...n, userId }, tx);
  }

  /** Users responsible for a patient's current care at a hospital: attending doctor of the active admission. */
  async careTeam(patientId: string, hospitalId: string, tx?: Tx): Promise<string[]> {
    const db = tx ?? this.prisma;
    const adm = await db.hospitalAdmission.findFirst({ where: { patientId, hospitalId, status: 'ADMITTED' }, select: { attendingId: true } });
    return adm ? [adm.attendingId] : [];
  }

  async patientUserId(patientId: string, tx?: Tx): Promise<string | null> {
    const db = tx ?? this.prisma;
    const p = await db.patient.findUnique({ where: { id: patientId }, select: { userId: true } });
    return p?.userId ?? null;
  }
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Ctx() ctx: AuthContext) {
    const [items, unread] = await Promise.all([
      this.prisma.notification.findMany({ where: { userId: ctx.userId }, orderBy: { createdAt: 'desc' }, take: 50 }),
      this.prisma.notification.count({ where: { userId: ctx.userId, readAt: null } }),
    ]);
    return { items, unread };
  }

  @Post(':id/read')
  async read(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.notification.updateMany({ where: { id, userId: ctx.userId }, data: { readAt: new Date() } });
    return { ok: true };
  }

  @Post('read-all')
  async readAll(@Ctx() ctx: AuthContext) {
    await this.prisma.notification.updateMany({ where: { userId: ctx.userId, readAt: null }, data: { readAt: new Date() } });
    return { ok: true };
  }
}
