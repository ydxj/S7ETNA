import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket, MessageBody, OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer,
} from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuthContextResolver, AccessTokenPayload } from '../auth/context-resolver.service';
import { loadConfig } from '../config/config';

/**
 * Real-time signals for desktop ↔ mobile synchronisation.
 * Only *change signals* are pushed ("patient X's record changed", "you have a notification");
 * clients then re-fetch through the authorised REST API, so no medical content travels over
 * the socket. Joining a patient room requires the same access-policy check as reading the record.
 */
@WebSocketGateway({ namespace: '/realtime', cors: { origin: true } })
export class RealtimeGateway implements OnGatewayConnection {
  @WebSocketServer() server: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly resolver: AuthContextResolver,
    private readonly policy: AccessPolicyService,
  ) {}

  handleConnection(client: Socket) {
    // Messages can arrive before authentication finishes; handlers await this promise.
    client.data.ready = (async () => {
      try {
        const token = String(client.handshake.auth?.token ?? '');
        const payload = await this.jwt.verifyAsync<AccessTokenPayload>(token, { secret: loadConfig().jwtAccessSecret });
        client.data.ctx = await this.resolver.resolve(payload);
        await client.join(`user:${payload.sub}`);
        return true;
      } catch {
        client.emit('auth_error', { code: 'UNAUTHORIZED' });
        client.disconnect(true);
        return false;
      }
    })();
    return client.data.ready;
  }

  @SubscribeMessage('patient:subscribe')
  async subscribePatient(@ConnectedSocket() client: Socket, @MessageBody() body: { patientId?: string }) {
    await client.data.ready;
    if (!client.data.ctx || typeof body?.patientId !== 'string' || !/^[0-9a-f-]{36}$/.test(body.patientId)) return { ok: false };
    try {
      const decision = await this.policy.evaluate(client.data.ctx, body.patientId);
      if (!decision.allowed) return { ok: false };
      await client.join(`patient:${body.patientId}`);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  @SubscribeMessage('patient:unsubscribe')
  async unsubscribePatient(@ConnectedSocket() client: Socket, @MessageBody() body: { patientId?: string }) {
    if (typeof body?.patientId === 'string') await client.leave(`patient:${body.patientId}`);
    return { ok: true };
  }

  emitPatientChanged(patientId: string, type: string) {
    this.server?.to(`patient:${patientId}`).emit('patient:changed', { patientId, type, at: new Date().toISOString() });
  }

  emitToUser(userId: string, event: string, payload: unknown) {
    this.server?.to(`user:${userId}`).emit(event, payload);
  }

  disconnectUser(userId: string) {
    this.server?.in(`user:${userId}`).disconnectSockets(true);
  }
}
