import type { PatientIdentity } from '@s7etna/shared-types';
import type { TranslationKey } from '@s7etna/i18n';
import { ageFrom, displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, CheckCircle2, FlaskConical, HeartPulse, ScanLine, Stethoscope } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, SectionTitle, Skeleton } from '@/components/data';
import { Badge, Button, Card, cx, EmptyState, ErrorState, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

interface Workspace {
  inpatients: { admissionId: string; patient: PatientIdentity; department: string; bed: string | null; reason: string; admittedAt: string; dayOfStay: number; allergies: { substance: string; severity: string }[]; latestVitals: Record<string, { value: number; interpretation: string | null }>; abnormalVitals: string[] }[];
  schedule: { id: string; startsAt: string; durationMin: number; reason: string; status: string; patient: PatientIdentity }[];
  resultsToValidate: { id: string; patient: PatientIdentity; resultedAt: string; priority: string; abnormal: number; tests: string[] }[];
  recentConsultations: { id: string; startedAt: string; status: string; chiefComplaint: string; diagnosis: string | null; patient: PatientIdentity }[];
  openConsultations: { id: string; startedAt: string; chiefComplaint: string; patient: PatientIdentity }[];
}

export function DoctorWorkspace() {
  const { t, tm, d } = useI18n();
  const user = useSession((s) => s.user)!;
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['workspace', 'doctor'], queryFn: () => api().get<Workspace>('/workspace/doctor'), refetchInterval: 45_000 });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const w = q.data;
  const now = Date.now();
  const next = w?.schedule.find((s) => new Date(s.startsAt).getTime() + s.durationMin * 60000 > now && s.status !== 'COMPLETED' && s.status !== 'CANCELLED');

  const validate = async (id: string) => {
    try {
      await api().post(`/laboratory/orders/${id}/validate`);
      toast.ok(t('lab.VALIDATED'));
      qc.invalidateQueries({ queryKey: ['workspace', 'doctor'] });
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <div className="flex items-end justify-between mb-5">
        <div>
          <p className="text-[13px] text-ink-500">{d(new Date())} · {user.membership?.departmentName}</p>
          <h1 className="text-[22px] font-semibold mt-0.5">{t('dashboard.greeting', { name: user.displayName })}</h1>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<Stethoscope className="h-4 w-4" />} onClick={() => nav('/consultations')}>{t('nav.consultations')}</Button>
          <Button icon={<ScanLine className="h-4 w-4" />} onClick={() => nav('/identify')}>{t('nav.identify')}</Button>
        </div>
      </div>

      <div className="grid grid-cols-[340px_1fr] gap-5 items-start">
        {/* Day agenda — a vertical schedule rather than a card grid */}
        <Card padded={false}>
          <div className="px-5 pt-4"><SectionTitle sub={`${w?.schedule.length ?? 0} ${t('appointments.title').toLowerCase()}`}>{t('doctor.agenda')}</SectionTitle></div>
          {!w ? <div className="p-5 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div> : !w.schedule.length ? <EmptyState title={t('appointments.none')} /> : (
            <ol className="pb-2">
              {w.schedule.map((s) => {
                const isNext = s.id === next?.id;
                const past = new Date(s.startsAt).getTime() + s.durationMin * 60000 < now;
                return (
                  <li key={s.id}>
                    <Link to={`/patients/${s.patient.id}`} className={cx('flex gap-3 px-5 py-2.5 border-s-[3px] hover:bg-canvas', isNext ? 'border-teal-600 bg-teal-50/40' : 'border-transparent', past && s.status !== 'CHECKED_IN' && 'opacity-60')}>
                      <span className="num w-11 text-[13px] font-semibold text-ink-700 pt-0.5">{tm(s.startsAt)}</span>
                      <span className="flex-1 min-w-0">
                        <span className="block text-[13.5px] font-medium truncate">{s.patient.firstName} {s.patient.lastName}</span>
                        <span className="block text-[12px] text-ink-500 truncate">{s.reason}</span>
                      </span>
                      <Badge tone={s.status === 'CHECKED_IN' ? 'teal' : s.status === 'COMPLETED' ? 'ok' : s.status === 'NO_SHOW' ? 'warn' : 'neutral'}>{t(`appointments.${s.status}` as TranslationKey)}</Badge>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>

        <div className="space-y-5">
          {w && w.openConsultations.length > 0 && (
            <div className="rounded-lg border border-teal-200 bg-teal-50/50 px-5 py-3 flex items-center gap-3">
              <Stethoscope className="h-4 w-4 text-teal-700" />
              <span className="text-sm flex-1">{t('doctor.openConsultations', { n: w.openConsultations.length })} — {w.openConsultations.map((c) => `${c.patient.firstName} ${c.patient.lastName}`).join(', ')}</span>
              <Button size="sm" onClick={() => nav(`/patients/${w.openConsultations[0].patient.id}?tab=consultations`)}>{t('doctor.resume')}</Button>
            </div>
          )}

          <section>
            <SectionTitle sub={t('doctor.inpatientsSub')}>{t('dashboard.myPatients')}</SectionTitle>
            {!w ? <Skeleton className="h-32" /> : !w.inpatients.length ? <Card><EmptyState title={t('common.empty')} /></Card> : (
              <div className="rounded-lg border border-ink-100 bg-surface shadow-card divide-y divide-ink-100">
                {w.inpatients.map((p) => (
                  <Link key={p.admissionId} to={`/patients/${p.patient.id}`} className="grid grid-cols-[auto_1.3fr_1fr_1.2fr_auto] items-center gap-4 px-5 py-3 hover:bg-canvas">
                    <Avatar initials={p.patient.photoInitials} size={34} />
                    <div className="min-w-0">
                      <div className="font-medium truncate">{p.patient.firstName} {p.patient.lastName}</div>
                      <div className="text-[12px] text-ink-500 num">{p.patient.sex === 'FEMALE' ? 'F' : 'M'} · {ageFrom(p.patient.dateOfBirth)} {t('common.years')} · {displayMedicalId(p.patient.medicalId)}</div>
                    </div>
                    <div className="text-[12.5px] min-w-0">
                      <div className="text-ink-900 truncate">{p.reason}</div>
                      <div className="text-ink-500 num">{p.bed ?? '—'} · J{p.dayOfStay}</div>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {p.allergies.map((a) => <Badge key={a.substance} tone="crit" icon={<AlertTriangle className="h-3 w-3" />}>{a.substance}</Badge>)}
                      {p.abnormalVitals.map((c) => <Badge key={c} tone="warn" icon={<HeartPulse className="h-3 w-3" />}>{t(`vitals.${c}` as TranslationKey)} {p.latestVitals[c]?.value}</Badge>)}
                      {!p.allergies.length && !p.abnormalVitals.length && <span className="text-[12px] text-ink-400">{t('doctor.stable')}</span>}
                    </div>
                    <ArrowRight className="h-4 w-4 text-ink-300 rtl:rotate-180" />
                  </Link>
                ))}
              </div>
            )}
          </section>

          <div className="grid grid-cols-2 gap-5">
            <Card title={t('doctor.toValidate')} padded={false}>
              {!w ? <Skeleton className="h-24 m-4" /> : !w.resultsToValidate.length ? <EmptyState icon={<CheckCircle2 className="h-7 w-7" />} title={t('doctor.nothingToValidate')} /> : (
                <ul className="divide-y divide-ink-100">
                  {w.resultsToValidate.slice(0, 6).map((o) => (
                    <li key={o.id} className="flex items-center gap-3 px-5 py-2.5">
                      <FlaskConical className={o.abnormal ? 'h-4 w-4 text-crit-500' : 'h-4 w-4 text-ink-400'} />
                      <Link to={`/patients/${o.patient.id}?tab=labs`} className="flex-1 min-w-0 hover:text-teal-700">
                        <span className="block text-[13px] font-medium truncate">{o.patient.firstName} {o.patient.lastName}</span>
                        <span className="block text-[12px] text-ink-500 truncate">{o.tests.join(', ')}{o.abnormal ? ` · ${o.abnormal} ${t('doctor.abnormal')}` : ''}</span>
                      </Link>
                      <Button size="sm" variant="secondary" onClick={() => validate(o.id)}>{t('lab.validate')}</Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card title={t('doctor.recentConsultations')} padded={false}>
              {!w ? <Skeleton className="h-24 m-4" /> : !w.recentConsultations.length ? <EmptyState title={t('common.empty')} /> : (
                <ul className="divide-y divide-ink-100">
                  {w.recentConsultations.slice(0, 6).map((c) => (
                    <li key={c.id}>
                      <Link to={`/patients/${c.patient.id}?tab=consultations`} className="flex items-center gap-3 px-5 py-2.5 hover:bg-canvas">
                        <span className="num text-[12px] text-ink-500 w-16">{d(c.startedAt).split(' ').slice(0, 2).join(' ')}</span>
                        <span className="flex-1 min-w-0"><span className="block text-[13px] font-medium truncate">{c.patient.firstName} {c.patient.lastName}</span><span className="block text-[12px] text-ink-500 truncate">{c.diagnosis ?? c.chiefComplaint}</span></span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </div>
      </div>
    </>
  );
}
