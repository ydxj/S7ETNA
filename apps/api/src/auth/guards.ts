import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Permission } from '@s7etna/shared-types';
import type { Request } from 'express';
import { AuthContext, forbidden, IS_PUBLIC, PERMISSIONS_KEY } from '../common/common';
import { loadConfig } from '../config/config';
import { AccessTokenPayload, AuthContextResolver } from './context-resolver.service';

/** Global guard: every route requires a valid access token unless marked @Public(). */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly jwt: JwtService, private readonly resolver: AuthContextResolver) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;
    const req = context.switchToHttp().getRequest<Request & { auth?: AuthContext; correlationId?: string }>();
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw new UnauthorizedException({ message: 'Authentication required', code: 'UNAUTHENTICATED' });
    let payload: AccessTokenPayload & { typ?: string };
    try {
      payload = await this.jwt.verifyAsync(header.slice(7), { secret: loadConfig().jwtAccessSecret });
    } catch {
      throw new UnauthorizedException({ message: 'Invalid or expired token', code: 'TOKEN_INVALID' });
    }
    if (payload.typ !== 'access') throw new UnauthorizedException({ message: 'Invalid token type', code: 'TOKEN_INVALID' });
    const ctx = await this.resolver.resolve(payload);
    ctx.ip = req.ip;
    ctx.correlationId = req.correlationId;
    req.auth = ctx;
    return true;
  }
}

/** Global guard: enforces @RequirePermissions() against the role's server-side permission set. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const required = this.reflector.getAllAndOverride<Permission[]>(PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    if (!required?.length) return true;
    const ctx = context.switchToHttp().getRequest<{ auth?: AuthContext }>().auth;
    if (!ctx) return false;
    const missing = required.filter((p) => !ctx.permissions.includes(p));
    if (missing.length) throw forbidden('PERMISSION_DENIED', `Missing permission: ${missing.join(', ')}`);
    return true;
  }
}
