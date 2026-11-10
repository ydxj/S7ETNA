/**
 * S7ETNA shared domain types.
 * Roles and the role → permission matrix live here so that the API (which enforces them)
 * and the clients (which only use them to shape navigation) never drift apart.
 * The backend remains the sole authority: frontend checks are cosmetic.
 */

export const ROLES = [
  'PATIENT',
  'DOCTOR',
  'NURSE',
  'RECEPTIONIST',
  'LAB_TECHNICIAN',
  'HOSPITAL_ADMIN',
  'PLATFORM_ADMIN',
] as const;
export type Role = (typeof ROLES)[number];

export const PROFESSIONAL_ROLES: Role[] = [
  'DOCTOR',
  'NURSE',
  'RECEPTIONIST',
  'LAB_TECHNICIAN',
  'HOSPITAL_ADMIN',
];

export const PERMISSIONS = {
  // identity
  PATIENT_IDENTIFY: 'patient.identify',
  PATIENT_SEARCH: 'patient.search',
  PATIENT_REGISTER: 'patient.register',
  PATIENT_READ_ADMIN: 'patient.read.admin',
  PATIENT_READ_CLINICAL: 'patient.read.clinical',
  PATIENT_READ_CONFIDENTIAL: 'patient.read.confidential',
  IDENTITY_RECONCILE: 'identity.reconcile',
  NFC_ISSUE: 'nfc.issue',
  NFC_REVOKE: 'nfc.revoke',
  // clinical
  ENCOUNTER_CREATE: 'encounter.create',
  DIAGNOSIS_CREATE: 'diagnosis.create',
  ALLERGY_RECORD: 'allergy.record',
  CONDITION_RECORD: 'condition.record',
  CLINICAL_NOTE_CREATE: 'clinical_note.create',
  PRESCRIPTION_CREATE: 'prescription.create',
  MEDADMIN_RECORD: 'medadmin.record',
  OBSERVATION_CREATE: 'observation.create',
  NURSING_NOTE_CREATE: 'nursing_note.create',
  LAB_ORDER_CREATE: 'lab.order.create',
  LAB_ORDER_PROCESS: 'lab.order.process',
  LAB_RESULT_ENTER: 'lab.result.enter',
  LAB_RESULT_VALIDATE: 'lab.result.validate',
  LAB_RESULT_READ: 'lab.result.read',
  DOCUMENT_UPLOAD: 'document.upload',
  // operations
  APPOINTMENT_MANAGE: 'appointment.manage',
  ADMISSION_MANAGE: 'admission.manage',
  BED_MANAGE: 'bed.manage',
  DEPARTMENT_MANAGE: 'department.manage',
  STAFF_MANAGE: 'staff.manage',
  HOSPITAL_DASHBOARD: 'hospital.dashboard',
  EMERGENCY_ACCESS: 'emergency.access',
  AUDIT_READ: 'audit.read',
  // platform
  ORG_MANAGE: 'org.manage',
  /** Create and edit hospitals platform-wide. Platform administrators only — never hospital admins. */
  HOSPITAL_MANAGE: 'platform.hospital.manage',
  PLATFORM_MONITOR: 'platform.monitor',
  // patient self-service
  SELF_READ: 'self.read',
  SELF_MANAGE: 'self.manage',
  AI_ASSISTANT: 'ai.assistant',
} as const;
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

const P = PERMISSIONS;

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  PATIENT: [P.SELF_READ, P.SELF_MANAGE, P.AI_ASSISTANT],
  DOCTOR: [
    P.PATIENT_IDENTIFY, P.PATIENT_SEARCH, P.PATIENT_READ_ADMIN, P.PATIENT_READ_CLINICAL,
    P.PATIENT_READ_CONFIDENTIAL, P.ENCOUNTER_CREATE, P.DIAGNOSIS_CREATE, P.ALLERGY_RECORD,
    P.CONDITION_RECORD, P.CLINICAL_NOTE_CREATE, P.PRESCRIPTION_CREATE, P.OBSERVATION_CREATE,
    P.LAB_ORDER_CREATE, P.LAB_RESULT_READ, P.LAB_RESULT_VALIDATE, P.DOCUMENT_UPLOAD,
    P.EMERGENCY_ACCESS,
  ],
  NURSE: [
    P.PATIENT_IDENTIFY, P.PATIENT_SEARCH, P.PATIENT_READ_ADMIN, P.PATIENT_READ_CLINICAL,
    P.MEDADMIN_RECORD, P.OBSERVATION_CREATE, P.NURSING_NOTE_CREATE, P.ALLERGY_RECORD,
    P.LAB_RESULT_READ, P.EMERGENCY_ACCESS,
  ],
  RECEPTIONIST: [
    P.PATIENT_IDENTIFY, P.PATIENT_SEARCH, P.PATIENT_REGISTER, P.PATIENT_READ_ADMIN,
    P.NFC_ISSUE, P.NFC_REVOKE, P.APPOINTMENT_MANAGE, P.ADMISSION_MANAGE, P.HOSPITAL_DASHBOARD,
  ],
  LAB_TECHNICIAN: [
    P.PATIENT_IDENTIFY, P.PATIENT_READ_ADMIN, P.LAB_ORDER_PROCESS, P.LAB_RESULT_ENTER,
    P.LAB_RESULT_READ, P.DOCUMENT_UPLOAD,
  ],
  HOSPITAL_ADMIN: [
    P.DEPARTMENT_MANAGE, P.STAFF_MANAGE, P.BED_MANAGE, P.HOSPITAL_DASHBOARD, P.AUDIT_READ,
    P.APPOINTMENT_MANAGE, P.IDENTITY_RECONCILE,
  ],
  PLATFORM_ADMIN: [P.ORG_MANAGE, P.HOSPITAL_MANAGE, P.PLATFORM_MONITOR, P.AUDIT_READ],
};

export function roleHas(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

/* ------------------------------------------------------------------ */
/* Enumerations mirrored from the database                              */
/* ------------------------------------------------------------------ */

export type VerificationStatus = 'PATIENT_REPORTED' | 'IMPORTED' | 'PROFESSIONALLY_VERIFIED';
export type RecordStatus = 'ACTIVE' | 'AMENDED' | 'ENTERED_IN_ERROR' | 'RESOLVED' | 'INACTIVE';
export type CardStatus = 'PENDING' | 'ACTIVE' | 'REVOKED' | 'LOST' | 'REPLACED';
export type AdministrationStatus =
  | 'ADMINISTERED'
  | 'REFUSED'
  | 'MISSED'
  | 'DELAYED'
  | 'NOT_ADMINISTERED'
  | 'HELD';
export type DoseStatus = 'SCHEDULED' | 'COMPLETED' | 'CANCELLED';
export type EncounterStatus = 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
export type AppointmentStatus = 'BOOKED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
export type AdmissionStatus = 'ADMITTED' | 'DISCHARGED' | 'CANCELLED';
export type BedStatus = 'AVAILABLE' | 'OCCUPIED' | 'CLEANING' | 'OUT_OF_SERVICE';
export type LabOrderStatus = 'REQUESTED' | 'RECEIVED' | 'IN_PROGRESS' | 'RESULTED' | 'VALIDATED' | 'CANCELLED';
export type Severity = 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL';
export type Route = 'ORAL' | 'IV' | 'IM' | 'SC' | 'TOPICAL' | 'INHALED' | 'RECTAL' | 'SUBLINGUAL' | 'OTHER';
export type Locale = 'fr' | 'ar' | 'en';

export const ADMINISTRATION_STATUSES: AdministrationStatus[] = [
  'ADMINISTERED', 'REFUSED', 'MISSED', 'DELAYED', 'NOT_ADMINISTERED', 'HELD',
];
export const ROUTES: Route[] = ['ORAL', 'IV', 'IM', 'SC', 'TOPICAL', 'INHALED', 'RECTAL', 'SUBLINGUAL', 'OTHER'];

export type TimelineEventType =
  | 'PATIENT_REGISTERED'
  | 'ENCOUNTER_STARTED'
  | 'ENCOUNTER_COMPLETED'
  | 'DIAGNOSIS_RECORDED'
  | 'DIAGNOSIS_AMENDED'
  | 'ALLERGY_RECORDED'
  | 'CONDITION_RECORDED'
  | 'CLINICAL_NOTE_ADDED'
  | 'PRESCRIPTION_ISSUED'
  | 'MEDICATION_ADMINISTRATION'
  | 'OBSERVATION_RECORDED'
  | 'NURSING_NOTE_ADDED'
  | 'LAB_ORDERED'
  | 'LAB_RESULT_PUBLISHED'
  | 'ADMITTED'
  | 'DISCHARGED'
  | 'APPOINTMENT_BOOKED'
  | 'CHECKED_IN'
  | 'EMERGENCY_ACCESS'
  | 'DOCUMENT_ADDED';

/* ------------------------------------------------------------------ */
/* API contracts                                                        */
/* ------------------------------------------------------------------ */

export interface ApiError {
  statusCode: number;
  error: string;
  message: string | string[];
  code?: string;
  correlationId?: string;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface SessionUser {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  permissions: Permission[];
  locale: Locale;
  patientId?: string | null;
  medicalId?: string | null;
  membership?: {
    id: string;
    organizationId: string;
    organizationName: string;
    hospitalId: string;
    hospitalName: string;
    hospitalCity: string;
    departmentId?: string | null;
    departmentName?: string | null;
  } | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  user: SessionUser;
}

export interface PatientIdentity {
  id: string;
  medicalId: string;
  firstName: string;
  lastName: string;
  firstNameAr?: string | null;
  lastNameAr?: string | null;
  dateOfBirth: string;
  sex: 'MALE' | 'FEMALE' | 'OTHER' | 'UNKNOWN';
  city?: string | null;
  photoInitials: string;
}

export interface AccessDecision {
  allowed: boolean;
  level: 'NONE' | 'ADMINISTRATIVE' | 'CLINICAL' | 'EMERGENCY' | 'SELF';
  basis: string[];
  canEstablishCare: boolean;
  emergencySessionId?: string | null;
}

export interface IdentificationResult {
  patient: PatientIdentity;
  method: 'NFC' | 'QR' | 'MEDICAL_ID';
  access: AccessDecision;
}

export interface CriticalAlert {
  kind: 'ALLERGY' | 'CONDITION' | 'WARNING';
  label: string;
  severity: Severity;
  verification: VerificationStatus;
}

export interface TimelineEvent {
  id: string;
  type: TimelineEventType;
  occurredAt: string;
  recordedAt: string;
  status: string;
  summary: string;
  details: Record<string, unknown>;
  resourceType: string;
  resourceId: string;
  organization: { id: string; name: string };
  hospital?: { id: string; name: string; city: string } | null;
  actor?: { id: string; displayName: string; role: Role } | null;
}

export interface MedicationDose {
  id: string;
  scheduledAt: string;
  status: DoseStatus;
  prescriptionItemId: string;
  medicationName: string;
  activeIngredient: string;
  doseAmount: string;
  doseUnit: string;
  route: Route;
  frequencyLabel: string;
  instructions?: string | null;
  prescriber: string;
  administration?: {
    id: string;
    status: AdministrationStatus;
    occurredAt: string;
    recordedAt: string;
    nurse: string;
    reason?: string | null;
  } | null;
  warnings: string[];
}

export interface AiAnswer {
  conversationId: string;
  messageId: string;
  content: string;
  simulated: boolean;
  safety: {
    category: 'INFORMATIONAL' | 'OUT_OF_SCOPE' | 'URGENT' | 'REFUSED_CLINICAL_DECISION';
    escalation?: string | null;
  };
  sources: { kind: string; label: string }[];
}

/** Prefixes encoded in identification credentials (NFC NDEF record / QR payload). */
export const CREDENTIAL_PREFIX = { NFC: 's7n:1:', QR: 's7q:1:' } as const;

/** Timeline categories shared by API filtering and the desktop/mobile filter chips. */
export const TIMELINE_CATEGORIES = {
  clinical: ['ENCOUNTER_STARTED', 'ENCOUNTER_COMPLETED', 'DIAGNOSIS_RECORDED', 'DIAGNOSIS_AMENDED', 'CLINICAL_NOTE_ADDED', 'ALLERGY_RECORDED', 'CONDITION_RECORDED'],
  medication: ['PRESCRIPTION_ISSUED', 'MEDICATION_ADMINISTRATION'],
  laboratory: ['LAB_ORDERED', 'LAB_RESULT_PUBLISHED'],
  nursing: ['NURSING_NOTE_ADDED', 'OBSERVATION_RECORDED'],
  stay: ['ADMITTED', 'DISCHARGED', 'APPOINTMENT_BOOKED', 'CHECKED_IN', 'PATIENT_REGISTERED', 'DOCUMENT_ADDED', 'EMERGENCY_ACCESS'],
} as const satisfies Record<string, readonly TimelineEventType[]>;
export type TimelineCategory = keyof typeof TIMELINE_CATEGORIES;
