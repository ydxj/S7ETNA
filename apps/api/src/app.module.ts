import { Controller, Get, Global, MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AccessModule } from './access/access-policy.service';
import { AiController, AiService } from './ai/ai';
import { AnalyticsController, AnalyticsService } from './analytics/analytics';
import { ContactController } from './platform/contact';
import { AuditController, AuditService } from './audit/audit.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { AuthContextResolver } from './auth/context-resolver.service';
import { JwtAuthGuard, PermissionsGuard } from './auth/guards';
import { MedicationController, MedicationService } from './clinical/medication';
import { ClinicalRecordsController, ClinicalRecordsService } from './clinical/records';
import { AllExceptionsFilter, CorrelationMiddleware, Public } from './common/common';
import { DocumentsController, DocumentsService } from './documents/documents';
import { EmergencyController, EmergencyService } from './emergency/emergency';
import { FhirController } from './fhir/fhir';
import { HospitalController, HospitalService } from './hospital/hospital';
import { MyNfcController, NfcController, PatientIdentityController, QrController, IdentityService } from './identity/identity';
import { LaboratoryController, LaboratoryService } from './laboratory/laboratory';
import { MeController, MeService } from './me/me';
import { NotificationsController, NotificationsService } from './notifications/notifications';
import { PatientsController } from './patients/patients.controller';
import { PatientsService } from './patients/patients.service';
import { PlatformController, PlatformHospitalsController, PlatformService } from './platform/platform';
import { PrismaModule } from './prisma/prisma.service';
import { RealtimeGateway } from './realtime/realtime.gateway';
import { TimelineService } from './timeline/timeline.service';

@Controller('health')
class HealthController {
  @Public()
  @Get()
  health() {
    return { status: 'ok', service: 's7etna-api', time: new Date().toISOString() };
  }
}

/** Cross-cutting services every feature depends on. */
@Global()
@Module({
  imports: [JwtModule.register({})],
  providers: [AuditService, AuthContextResolver, RealtimeGateway, TimelineService, NotificationsService, AuthService],
  exports: [JwtModule, AuditService, AuthContextResolver, RealtimeGateway, TimelineService, NotificationsService, AuthService],
})
class CoreModule {}

@Module({
  imports: [
    PrismaModule,
    AccessModule,
    CoreModule,
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60000, limit: process.env.NODE_ENV === 'test' ? 100000 : 300 }]),
  ],
  controllers: [
    HealthController, AuthController, PatientsController, PatientIdentityController, NfcController, MyNfcController, QrController,
    ClinicalRecordsController, MedicationController, LaboratoryController, HospitalController,
    EmergencyController, MeController, NotificationsController, AiController, DocumentsController, PlatformController, PlatformHospitalsController,
    FhirController, AuditController, AnalyticsController, ContactController,
  ],
  providers: [
    PatientsService, IdentityService, ClinicalRecordsService, MedicationService, LaboratoryService,
    HospitalService, EmergencyService, MeService, AiService, DocumentsService, PlatformService, AnalyticsService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(CorrelationMiddleware).forRoutes('*');
  }
}
