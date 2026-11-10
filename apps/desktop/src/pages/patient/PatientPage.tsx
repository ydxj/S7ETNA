import type { TranslationKey } from '@s7etna/i18n';
import { ageFrom, displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, CreditCard, Droplet, Lock, Phone, Pill, ScanLine, ShieldCheck, Siren } from 'lucide-react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Avatar, Skeleton } from '@/components/data';
import { Badge, Button, cx, ErrorState, SeverityBadge, Tabs, VerificationBadge } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { usePatientRealtime } from '@/lib/realtime';
import { useCan, useSession } from '@/lib/session';
import type { Summary } from '@/lib/types';
import { AdminTab } from './AdminTab';
import { AdmissionsTab } from './AdmissionsTab';
import { ConsultationsTab } from './ConsultationsTab';
import { DocumentsTab } from './DocumentsTab';
import { LabsTab } from './LabsTab';
import { MedicationTab } from './MedicationTab';
import { OverviewTab } from './OverviewTab';
import { TimelineTab } from './TimelineTab';
import { VitalsTab } from './VitalsTab';

type Tab = 'overview' | 'timeline' | 'medications' | 'consultations' | 'vitals' | 'labs' | 'documents' | 'admissions' | 'admin';

export function usePatientSummary(id: string) {
  return useQuery({ queryKey: ['patient', id, 'summary'], queryFn: () => api().get<Summary>(`/patients/${id}/summary`) });
}

export function PatientPage() {
  const { id = '' } = useParams();
  const { t } = useI18n();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = useSession((s) => s.user!.role);
  const canEmergency = useCan('emergency.access');
  const q = usePatientSummary(id);
  usePatientRealtime(q.data ? id : undefined);
  const clinical = q.data?.access.level === 'CLINICAL' || q.data?.access.level === 'EMERGENCY';
  const defaultTab: Tab = role === 'RECEPTIONIST' ? 'admin' : role === 'NURSE' ? 'medications' : 'overview';
  const tab = (params.get('tab') as Tab) ?? defaultTab;
  const setTab = (v: Tab) => setParams({ tab: v }, { replace: true });

  if (q.isLoading) return <div className="grid grid-cols-[300px_1fr] gap-5"><Skeleton className="h-[520px]" /><Skeleton className="h-[520px]" /></div>;
  if (q.isError) {
    const forbidden = q.error instanceof ApiRequestError && q.error.status === 403;
    return (
      <div className="max-w-xl mx-auto mt-16 text-center">
        <Lock className="h-10 w-10 mx-auto text-ink-300" />
        <h2 className="mt-4 text-lg font-semibold">{forbidden ? t('common.permissionDenied') : t('common.error')}</h2>
        {forbidden ? <p className="mt-2 text-sm text-ink-500">{t('identify.noAccess')}</p> : <div className="mt-4"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>}
        <div className="mt-6 flex justify-center gap-2">
          <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />} onClick={() => nav('/identify')}>{t('nav.identify')}</Button>
          {canEmergency && forbidden && <Button variant="danger" icon={<Siren className="h-4 w-4" />} onClick={() => nav(`/emergency?patient=${id}`)}>{t('emergency.title')}</Button>}
        </div>
      </div>
    );
  }
  const s = q.data!;
  const items: { value: Tab; label: string }[] = clinical
    ? [
        { value: 'overview', label: t('patient.overview') },
        { value: 'timeline', label: t('patient.timeline') },
        { value: 'medications', label: t('patient.medications') },
        { value: 'consultations', label: t('patient.consultations') },
        { value: 'vitals', label: `${t('patient.vitals')} · ${t('patient.nursing')}` },
        { value: 'labs', label: t('patient.labs') },
        { value: 'documents', label: t('patient.documents') },
        { value: 'admissions', label: t('patient.hospitalizations') },
        { value: 'admin', label: t('patient.administrative') },
      ]
    : [
        { value: 'admin', label: t('patient.administrative') },
        { value: 'timeline', label: t('patient.timeline') },
        { value: 'admissions', label: t('patient.hospitalizations') },
      ];
  const active = items.some((i) => i.value === tab) ? tab : items[0].value;

  return (
    <>
      <PatientBanner s={s} />
      <div className="grid grid-cols-[300px_minmax(0,1fr)] gap-5 mt-5 items-start">
        <SummaryRail s={s} onTab={setTab} />
        <div className="min-w-0">
          <Tabs value={active} onChange={setTab} items={items} />
          <div className="mt-5">
            {active === 'overview' && <OverviewTab s={s} />}
            {active === 'timeline' && <TimelineTab patientId={id} />}
            {active === 'medications' && <MedicationTab patientId={id} s={s} />}
            {active === 'consultations' && <ConsultationsTab patientId={id} />}
            {active === 'vitals' && <VitalsTab patientId={id} />}
            {active === 'labs' && <LabsTab patientId={id} />}
            {active === 'documents' && <DocumentsTab patientId={id} />}
            {active === 'admissions' && <AdmissionsTab patientId={id} />}
            {active === 'admin' && <AdminTab s={s} />}
          </div>
        </div>
      </div>
    </>
  );
}

function PatientBanner({ s }: { s: Summary }) {
  const { t, d } = useI18n();
  const p = s.patient;
  const lvl = s.access.level;
  return (
    <div className="bg-surface rounded-lg border border-ink-200/70 shadow-card px-5 py-4 flex items-center gap-5">
      <Avatar initials={p.photoInitials} size={52} tone={p.sex === 'FEMALE' ? 'blue' : 'teal'} />
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <h1 className="text-[21px] font-semibold">{p.firstName} {p.lastName}</h1>
          {p.lastNameAr && <span className="font-arabic text-ink-500 text-[17px]" dir="rtl">{p.firstNameAr} {p.lastNameAr}</span>}
        </div>
        <dl className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-ink-700">
          <div className="flex gap-1.5"><dt className="text-ink-400">{t('patient.medicalId')}</dt><dd className="num font-semibold tracking-wide">{displayMedicalId(p.medicalId)}</dd></div>
          <div className="flex gap-1.5"><dt className="text-ink-400">{t('patient.born')}</dt><dd className="num">{d(p.dateOfBirth)} · {t('patient.age', { n: ageFrom(p.dateOfBirth) })}</dd></div>
          <div>{t(`patient.${p.sex}` as TranslationKey)}</div>
          {p.city && <div>{p.city}</div>}
          {s.bloodType && <div className="flex items-center gap-1" title={t('patient.bloodTypeNote')}><Droplet className="h-3.5 w-3.5 text-crit-500" /><span className="font-semibold">{s.bloodType.value}</span></div>}
        </dl>
      </div>
      <div className="flex flex-col items-end gap-1.5">
        <span className={cx('inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold', lvl === 'CLINICAL' ? 'bg-ok-50 text-ok-700' : lvl === 'EMERGENCY' ? 'bg-crit-500 text-white' : 'bg-blue-50 text-blue-600')}>
          <ShieldCheck className="h-3.5 w-3.5" />{t(`access.${lvl}` as TranslationKey)}
        </span>
        <span className="text-[11.5px] text-ink-400">{s.access.basis.map((b) => t(`access.basis.${b}` as TranslationKey)).join(' · ')}</span>
      </div>
    </div>
  );
}

/** Always-visible clinical essentials: alerts first, then treatment, stay and contacts. */
function SummaryRail({ s, onTab }: { s: Summary; onTab(t: Tab): void }) {
  const { t, d } = useI18n();
  const c = s.clinical;
  const cards = useQuery({ queryKey: ['patient', s.patient.id, 'cards'], queryFn: () => api().get<{ status: string; serial: string }[]>(`/nfc/patients/${s.patient.id}/cards`), retry: false });
  const activeCard = cards.data?.find((x) => x.status === 'ACTIVE');
  const block = 'bg-surface rounded-lg border border-ink-200/70 shadow-card';
  const head = 'px-4 pt-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-500 flex items-center justify-between';
  return (
    <aside className="space-y-3 sticky top-0">
      {c && (
        <section className={cx(block, c.allergies.length ? 'border-crit-500/30' : '')}>
          <div className={head}><span className="flex items-center gap-1.5"><AlertTriangle className={c.allergies.length ? 'h-3.5 w-3.5 text-crit-500' : 'h-3.5 w-3.5'} />{t('patient.allergies')}</span><span className="num">{c.allergies.length}</span></div>
          <div className="px-4 pb-3 space-y-2">
            {c.allergies.length ? c.allergies.map((a) => (
              <div key={a.id} className="flex items-start justify-between gap-2">
                <div className="min-w-0"><div className="text-[13.5px] font-semibold text-crit-700">{a.substance}</div>{a.reaction && <div className="text-[12px] text-ink-500">{a.reaction}</div>}<div className="mt-0.5"><VerificationBadge v={a.verification} /></div></div>
                <SeverityBadge s={a.severity} />
              </div>
            )) : <p className="text-[12.5px] text-ink-500">{t('patient.noAllergies')}<br /><span className="text-ink-400">{t('patient.allergiesUnknown')}</span></p>}
          </div>
        </section>
      )}
      {c && c.conditions.length > 0 && (
        <section className={block}>
          <div className={head}>{t('patient.conditions')}</div>
          <ul className="px-4 pb-3 space-y-1.5">
            {c.conditions.filter((x) => x.category === 'CHRONIC' || x.severity === 'HIGH').map((x) => <li key={x.id} className="flex items-center justify-between gap-2 text-[13px]"><span className="min-w-0 truncate">{x.name}</span>{x.code && <span className="num text-[11.5px] text-ink-400">{x.code}</span>}</li>)}
          </ul>
        </section>
      )}
      {c && (
        <section className={block}>
          <div className={head}><span className="flex items-center gap-1.5"><Pill className="h-3.5 w-3.5" />{t('rail.activeTreatment')}</span><button onClick={() => onTab('medications')} className="normal-case tracking-normal text-teal-700 font-medium">{t('common.seeAll')}</button></div>
          <ul className="px-4 pb-3 space-y-2">
            {c.activeMedications.length ? c.activeMedications.slice(0, 6).map((m) => (
              <li key={m.id} className="text-[13px]"><div className="font-medium">{m.name} <span className="text-ink-500 font-normal">{m.strength}</span></div><div className="text-[12px] text-ink-500 num">{m.doseAmount} {m.doseUnit} · {m.route} · {m.timesOfDay.join(' · ')}</div></li>
            )) : <li className="text-[12.5px] text-ink-500">{t('rail.noTreatment')}</li>}
          </ul>
        </section>
      )}
      <section className={block}>
        <div className={head}><span className="flex items-center gap-1.5"><BedDouble className="h-3.5 w-3.5" />{t('rail.stay')}</span></div>
        <div className="px-4 pb-3 text-[13px]">
          {s.activeAdmission ? (
            <><div className="font-medium">{s.activeAdmission.department}</div><div className="text-ink-500 num text-[12.5px]">{s.activeAdmission.bed} · {t('admissions.admittedAt')} {d(s.activeAdmission.admittedAt)}</div>{s.activeAdmission.reason && <div className="mt-1 text-[12.5px] text-ink-700">{s.activeAdmission.reason}</div>}</>
          ) : <span className="text-ink-500">{t('directory.outpatient')}</span>}
        </div>
      </section>
      <section className={block}>
        <div className={head}>{t('rail.identity')}</div>
        <div className="px-4 pb-3 space-y-2 text-[12.5px]">
          <div className="flex items-center gap-2"><CreditCard className="h-3.5 w-3.5 text-ink-400" />{activeCard ? <><span className="num">{activeCard.serial}</span><Badge tone="ok">{t('nfc.ACTIVE')}</Badge></> : <span className="text-ink-500">{t('nfc.noCard')}</span>}</div>
          {s.demographics.phone && <div className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-ink-400" /><span className="num">{s.demographics.phone}</span></div>}
          {s.demographics.emergencyContacts[0] && <div className="text-ink-700"><span className="text-ink-400">{t('patient.emergencyContact')} · </span>{s.demographics.emergencyContacts[0].name} ({s.demographics.emergencyContacts[0].relationship}) <span className="num">{s.demographics.emergencyContacts[0].phone}</span></div>}
        </div>
      </section>
    </aside>
  );
}
