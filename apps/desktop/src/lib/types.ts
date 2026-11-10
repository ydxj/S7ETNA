import type { AccessDecision, PatientIdentity } from '@s7etna/shared-types';

export interface Dashboard {
  role: string;
  appointmentsToday: number;
  currentAdmissions: number;
  beds: { available: number; occupied: number; cleaning: number; outOfService: number };
  pendingLabs: number;
  dosesDue: number;
  myAppointments: number;
  myInpatients: number;
  activityToday: { action: string; count: number }[];
  platform?: { organizations: { status: string; _count: number }[]; hospitals: number; patients: number; users: number };
}

export interface Appointment {
  id: string;
  startsAt: string;
  durationMin: number;
  reason: string;
  status: 'BOOKED' | 'CHECKED_IN' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';
  practitionerId: string;
  practitionerName: string;
  patient: { id: string; medicalId: string; firstName: string; lastName: string; dateOfBirth: string };
}

export interface AdmissionRow {
  id: string;
  status: string;
  admittedAt: string;
  dischargedAt: string | null;
  patient: { id: string; medicalId: string; firstName: string; lastName: string; dateOfBirth: string; sex: string };
  department: string;
  bed: string | null;
  attending: string;
  attendingId: string;
  reason: string | null;
  hasDischargeSummary: boolean;
}

export interface PatientHeader {
  patient: PatientIdentity;
  access: AccessDecision;
}

export interface Summary {
  patient: PatientIdentity;
  access: AccessDecision;
  demographics: {
    phone: string | null; email: string | null; addressLine: string | null; city: string | null; preferredLanguage: string;
    identifiers: { system: string; masked: string }[];
    emergencyContacts: { id: string; name: string; relationship: string; phone: string }[];
  };
  activeAdmission: { id: string; department: string; admittedAt: string; bed: string | null; reason: string | null } | null;
  bloodType?: { value: string; verification: string } | null;
  clinical: null | {
    alerts: { kind: string; label: string; severity: string; verification: string }[];
    allergies: Allergy[];
    conditions: Condition[];
    activeMedications: { id: string; name: string; activeIngredient: string; strength: string; doseAmount: string; doseUnit: string; route: string; timesOfDay: string[]; startDate: string; endDate: string; instructions: string | null; prescriber: string }[];
    latestVitals: Record<string, { value: number; unit: string | null; at: string; interpretation: string | null }>;
    recentEncounters: { id: string; type: string; status: string; chiefComplaint: string; startedAt: string }[];
  };
}

export interface Allergy { id: string; substance: string; reaction: string | null; severity: string; status: string; verification: string; recordedAt: string; authorName?: string | null; amendReason?: string | null }
export interface Condition { id: string; name: string; code: string | null; category: string; severity: string; status: string; verification: string; recordedAt: string; authorName?: string | null }

export const fullName = (p: { firstName: string; lastName: string }) => `${p.firstName} ${p.lastName}`;
