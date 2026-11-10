import {
  ArgumentsHost, BadRequestException, Catch, ConflictException, createParamDecorator, ExceptionFilter, ExecutionContext,
  ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NestMiddleware, NotFoundException, SetMetadata,
} from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import type { Permission, Role } from '@s7etna/shared-types';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { randomUUID } from 'crypto';
import type { NextFunction, Request, Response } from 'express';

/* ───────────── Authenticated principal ───────────── */

export interface AuthContext {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  permissions: Permission[];
  sessionFamilyId: string;
  membershipId: string | null;
  organizationId: string | null;
  hospitalId: string | null;
  departmentId: string | null;
  emergencyCapable: boolean;
  patientId: string | null;
  ip?: string;
  correlationId?: string;
}

/* ───────────── Decorators ───────────── */

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const PERMISSIONS_KEY = 'permissions';
/** Requires ALL listed permissions (checked server-side by PermissionsGuard). */
export const RequirePermissions = (...p: Permission[]) => SetMetadata(PERMISSIONS_KEY, p);

export const Ctx = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthContext => ctx.switchToHttp().getRequest().auth);

/* ───────────── Domain errors (stable codes clients can translate) ───────────── */

export const forbidden = (code: string, message = 'Access denied') => new ForbiddenException({ message, code });
export const notFound = (code: string, message = 'Not found') => new NotFoundException({ message, code });
export const conflict = (code: string, message: string, details?: unknown) => new ConflictException({ message, code, details });
export const badRequest = (code: string, message: string) => new BadRequestException({ message, code });

export function requireTenant(ctx: AuthContext): { organizationId: string; hospitalId: string } {
  if (!ctx.organizationId || !ctx.hospitalId) throw forbidden('NO_FACILITY_CONTEXT', 'This action requires an active facility membership');
  return { organizationId: ctx.organizationId, hospitalId: ctx.hospitalId };
}

/* ───────────── Pagination ───────────── */

export class PageQuery {
  @ApiPropertyOptional({ default: 1 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) page?: number = 1;
  @ApiPropertyOptional({ default: 25 }) @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) pageSize?: number = 25;
}

export function paginate(q: PageQuery) {
  const page = q.page ?? 1;
  const pageSize = q.pageSize ?? 25;
  return { skip: (page - 1) * pageSize, take: pageSize, page, pageSize };
}

/* ───────────── Correlation id + structured access log ───────────── */

const VALID_CID = /^[A-Za-z0-9-]{8,64}$/;

@Injectable()
export class CorrelationMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');
  use(req: Request & { correlationId?: string }, res: Response, next: NextFunction) {
    const incoming = req.header('x-correlation-id');
    const id = incoming && VALID_CID.test(incoming) ? incoming : randomUUID();
    req.correlationId = id;
    res.setHeader('X-Correlation-Id', id);
    const start = Date.now();
    res.on('finish', () => {
      if (process.env.NODE_ENV === 'test') return;
      // Paths only — never query strings or bodies, which could contain identifiers.
      this.logger.log(JSON.stringify({ cid: id, m: req.method, p: req.originalUrl.split('?')[0], s: res.statusCode, ms: Date.now() - start }));
    });
    next();
  }
}

/* ───────────── Error envelope ───────────── */

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('Exceptions');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request & { correlationId?: string }>();
    const correlationId = req?.correlationId;
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let code: string | undefined;
    let details: unknown;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') message = body;
      else {
        const b = body as { message?: string | string[]; code?: string; details?: unknown };
        message = b.message ?? exception.message;
        code = b.code;
        details = b.details;
      }
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'A conflicting record already exists';
        code = 'UNIQUE_CONSTRAINT';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Record not found';
        code = 'NOT_FOUND';
      } else this.logger.error(`[${correlationId}] Prisma ${exception.code}: ${exception.message}`);
    } else {
      this.logger.error(`[${correlationId}] ${(exception as Error)?.stack ?? String(exception)}`);
    }
    if (!res?.status) return; // non-HTTP context (websocket)
    res.status(status).json({ statusCode: status, error: HttpStatus[status] ?? 'Error', message, code, details, correlationId });
  }
}
