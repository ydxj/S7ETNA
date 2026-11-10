import { Controller, Get, Header, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AccessPolicyService } from '../access/access-policy.service';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx } from '../common/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Read-only HL7 FHIR R4 *mappings* of core S7ETNA resources, used as an interoperability
 * reference. These are not validated against any national profile and S7ETNA does not claim
 * FHIR conformance. Access goes through the same policy as every other read.
 */
const SYSTEM = 'https://s7etna.ma/fhir/medical-id';
const verificationToFhir = (v: string) => (v === 'PROFESSIONALLY_VERIFIED' ? 'confirmed' : 'unconfirmed');
const LOINC: Record<string, { code: string; display: string }> = {
  HEART_RATE: { code: '8867-4', display: 'Heart rate' },
  SYSTOLIC_BP: { code: '8480-6', display: 'Systolic blood pressure' },
  DIASTOLIC_BP: { code: '8462-4', display: 'Diastolic blood pressure' },
  TEMPERATURE: { code: '8310-5', display: 'Body temperature' },
  RESPIRATORY_RATE: { code: '9279-1', display: 'Respiratory rate' },
  SPO2: { code: '59408-5', display: 'Oxygen saturation' },
  GLUCOSE: { code: '2339-0', display: 'Glucose' },
  WEIGHT: { code: '29463-7', display: 'Body weight' },
  PAIN_SCORE: { code: '72514-3', display: 'Pain severity' },
};

@ApiTags('fhir')
@ApiBearerAuth()
@Controller('fhir')
export class FhirController {
  constructor(private readonly prisma: PrismaService, private readonly policy: AccessPolicyService, private readonly audit: AuditService) {}

  @Get('Patient/:id/$everything')
  @Header('Content-Type', 'application/fhir+json')
  async everything(@Ctx() ctx: AuthContext, @Param('id', ParseUUIDPipe) id: string) {
    const access = await this.policy.assert(ctx, id, 'SELF_OR_CLINICAL');
    const org = this.policy.orgFilter(access);
    const orgN = this.policy.orgFilter(access, true);
    const [p, allergies, conditions, items, obs] = await Promise.all([
      this.prisma.patient.findUniqueOrThrow({ where: { id } }),
      this.prisma.allergy.findMany({ where: { patientId: id, status: 'ACTIVE', ...orgN } }),
      this.prisma.condition.findMany({ where: { patientId: id, status: 'ACTIVE', ...orgN } }),
      this.prisma.prescriptionItem.findMany({ where: { prescription: { patientId: id, ...org } }, include: { medication: true, prescription: true } }),
      this.prisma.observation.findMany({ where: { patientId: id, category: 'VITAL_SIGN', status: 'ACTIVE', ...org }, take: 100, orderBy: { effectiveAt: 'desc' } }),
    ]);
    await this.audit.log(ctx, { action: 'MEDICAL_RECORD_EXPORTED', patientId: id, metadata: { format: 'FHIR_R4_BUNDLE' } });
    const ref = { reference: `Patient/${p.id}` };
    const entries = [
      {
        resourceType: 'Patient', id: p.id,
        identifier: [{ system: SYSTEM, value: p.medicalId }],
        name: [{ family: p.lastName, given: [p.firstName] }, ...(p.lastNameAr ? [{ family: p.lastNameAr, given: [p.firstNameAr ?? ''], extension: [{ url: 'http://hl7.org/fhir/StructureDefinition/language', valueCode: 'ar' }] }] : [])],
        gender: p.sex === 'MALE' ? 'male' : p.sex === 'FEMALE' ? 'female' : p.sex === 'OTHER' ? 'other' : 'unknown',
        birthDate: p.dateOfBirth.toISOString().slice(0, 10),
        communication: [{ language: { coding: [{ system: 'urn:ietf:bcp:47', code: p.preferredLanguage }] }, preferred: true }],
      },
      ...allergies.map((a) => ({
        resourceType: 'AllergyIntolerance', id: a.id, patient: ref, code: { text: a.substance },
        verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-verification', code: verificationToFhir(a.verification) }] },
        criticality: a.severity === 'HIGH' || a.severity === 'CRITICAL' ? 'high' : 'low',
        reaction: a.reaction ? [{ manifestation: [{ text: a.reaction }] }] : undefined, recordedDate: a.recordedAt.toISOString(),
      })),
      ...conditions.map((c) => ({
        resourceType: 'Condition', id: c.id, subject: ref, code: { text: c.name, coding: c.code ? [{ system: 'http://hl7.org/fhir/sid/icd-10', code: c.code }] : [] },
        verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: verificationToFhir(c.verification) }] },
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
      })),
      ...items.map((i) => ({
        resourceType: 'MedicationRequest', id: i.id, subject: ref, intent: 'order',
        status: i.status === 'ACTIVE' ? 'active' : i.status === 'CANCELLED' ? 'cancelled' : 'completed',
        medicationCodeableConcept: { text: `${i.medication.name} ${i.medication.strength}`, coding: i.medication.atcCode ? [{ system: 'http://www.whocc.no/atc', code: i.medication.atcCode }] : [] },
        authoredOn: i.prescription.signedAt.toISOString(), requester: { reference: `Practitioner/${i.prescription.prescriberId}` },
        dosageInstruction: [{ text: i.instructions ?? undefined, timing: { repeat: { timeOfDay: i.timesOfDay.map((t) => `${t}:00`), boundsPeriod: { start: i.startDate.toISOString(), end: i.endDate.toISOString() } } }, route: { text: i.route }, doseAndRate: [{ doseQuantity: { value: Number(i.doseAmount), unit: i.doseUnit } }] }],
      })),
      ...obs.map((o) => ({
        resourceType: 'Observation', id: o.id, status: 'final', subject: ref,
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
        code: { coding: LOINC[o.code] ? [{ system: 'http://loinc.org', ...LOINC[o.code] }] : [], text: o.code },
        effectiveDateTime: o.effectiveAt.toISOString(), valueQuantity: { value: Number(o.valueNumeric), unit: o.unit },
      })),
    ];
    return { resourceType: 'Bundle', type: 'searchset', total: entries.length, entry: entries.map((resource) => ({ fullUrl: `${resource.resourceType}/${resource.id}`, resource })) };
  }
}
