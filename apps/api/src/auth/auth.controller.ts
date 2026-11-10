import { Body, Controller, Get, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsEmail, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { AuthContext, Ctx, Public } from '../common/common';
import { loadConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';

class LoginDto {
  @ApiProperty() @IsEmail() @MaxLength(200) email: string;
  @ApiProperty() @IsString() @Length(1, 200) password: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) deviceId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) deviceName?: string;
}
class DemoLoginDto {
  @ApiProperty() @IsString() @Length(2, 40) username: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) deviceId?: string;
}
class RefreshDto {
  @ApiProperty() @IsString() @Length(20, 200) refreshToken: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(64) deviceId?: string;
}
class LogoutDto {
  @ApiPropertyOptional() @IsOptional() @IsString() refreshToken?: string;
}
class ReauthDto {
  @ApiProperty() @IsString() @Length(1, 200) password: string;
}
class ResetRequestDto {
  @ApiProperty() @IsEmail() email: string;
}
class ResetConfirmDto {
  @ApiProperty() @IsString() @Length(20, 200) token: string;
  @ApiProperty() @IsString() @Length(10, 128) newPassword: string;
}

const clientInfo = (req: Request & { correlationId?: string }, deviceId?: string, deviceName?: string) => ({
  ip: req.ip,
  userAgent: `${req.header('x-s7-client') ?? ''} ${req.header('user-agent') ?? ''}`.trim(),
  deviceId,
  deviceName,
  correlationId: req.correlationId,
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService, private readonly prisma: PrismaService) {}

  @Public()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto.email, dto.password, clientInfo(req, dto.deviceId, dto.deviceName));
  }

  /** Synthetic demo accounts only; hard-disabled when NODE_ENV=production. */
  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('demo-login')
  @HttpCode(200)
  demoLogin(@Body() dto: DemoLoginDto, @Req() req: Request) {
    return this.auth.demoLogin(dto.username, clientInfo(req, dto.deviceId));
  }

  @Public()
  @Get('demo-accounts')
  async demoAccounts() {
    if (!loadConfig().demoMode) return { enabled: false, accounts: [] };
    const users = await this.prisma.user.findMany({
      where: { isDemo: true, status: 'ACTIVE', roles: { some: {} } },
      select: { demoUsername: true, displayName: true, roles: { select: { role: true } }, memberships: { select: { hospital: { select: { name: true, city: true } } }, take: 1 } },
      orderBy: { demoUsername: 'asc' },
    });
    return {
      enabled: true,
      accounts: users.map((u) => ({ username: u.demoUsername, displayName: u.displayName, role: u.roles[0]?.role, facility: u.memberships[0]?.hospital ?? null })),
    };
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, clientInfo(req, dto.deviceId));
  }

  @ApiBearerAuth()
  @Post('logout')
  @HttpCode(204)
  async logout(@Ctx() ctx: AuthContext, @Body() _dto: LogoutDto) {
    await this.auth.logout(ctx);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@Ctx() ctx: AuthContext) {
    return this.auth.sessionUser(ctx.userId, ctx.role, ctx.membershipId);
  }

  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('reauth')
  @HttpCode(200)
  reauth(@Ctx() ctx: AuthContext, @Body() dto: ReauthDto) {
    return this.auth.reauthenticate(ctx, dto.password);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('password-reset/request')
  @HttpCode(200)
  resetRequest(@Body() dto: ResetRequestDto, @Req() req: Request) {
    return this.auth.requestPasswordReset(dto.email, clientInfo(req));
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('password-reset/confirm')
  @HttpCode(200)
  resetConfirm(@Body() dto: ResetConfirmDto, @Req() req: Request) {
    return this.auth.confirmPasswordReset(dto.token, dto.newPassword, clientInfo(req));
  }
}
