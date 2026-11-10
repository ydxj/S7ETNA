import type { TranslationKey } from '@s7etna/i18n';
import type { TimelineCategory, TimelineEvent } from '@s7etna/shared-types';
import { useQuery } from '@tanstack/react-query';
import { Activity, BedDouble, CalendarCheck, ClipboardPlus, FileText, FlaskConical, HeartPulse, LogOut, NotebookPen, Pill, ShieldAlert, Stethoscope, UserPlus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Segmented, Skeleton } from '@/components/data';
import { Badge, Card, cx, EmptyState, ErrorState } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const ICON: Record<string, ReactNode> = {
  PATIENT_REGISTERED: <UserPlus className="h-4 w-4" />, ENCOUNTER_STARTED: <Stethoscope className="h-4 w-4" />, ENCOUNTER_COMPLETED: <Stethoscope className="h-4 w-4" />,
  DIAGNOSIS_RECORDED: <ClipboardPlus className="h-4 w-4" />, DIAGNOSIS_AMENDED: <ClipboardPlus className="h-4 w-4" />, PRESCRIPTION_ISSUED: <FileText className="h-4 w-4" />,
  MEDICATION_ADMINISTRATION: <Pill className="h-4 w-4" />, OBSERVATION_RECORDED: <HeartPulse className="h-4 w-4" />,
  NURSING_NOTE_ADDED: <NotebookPen className="h-4 w-4" />, LAB_ORDERED: <FlaskConical className="h-4 w-4" />, LAB_RESULT_PUBLISHED: <FlaskConical className="h-4 w-4" />,
  ADMITTED: <BedDouble className="h-4 w-4" />, DISCHARGED: <LogOut className="h-4 w-4" />, APPOINTMENT_BOOKED: <CalendarCheck className="h-4 w-4" />,
  CHECKED_IN: <CalendarCheck className="h-4 w-4" />, EMERGENCY_ACCESS: <ShieldAlert className="h-4 w-4" />, DOCUMENT_ADDED: <FileText className="h-4 w-4" />,
};
const TONE: Record<string, string> = {
  MEDICATION_ADMINISTRATION: 'text-teal-700 bg-teal-50', PRESCRIPTION_ISSUED: 'text-teal-700 bg-teal-50', LAB_RESULT_PUBLISHED: 'text-blue-600 bg-blue-50', LAB_ORDERED: 'text-blue-600 bg-blue-50',
  ADMITTED: 'text-ink-700 bg-sand-100', DISCHARGED: 'text-ink-700 bg-sand-100', EMERGENCY_ACCESS: 'text-crit-700 bg-crit-50', OBSERVATION_RECORDED: 'text-ink-700 bg-ink-100', NURSING_NOTE_ADDED: 'text-ink-700 bg-ink-100',
};
const WARN = ['REFUSED', 'MISSED', 'HELD', 'NOT_ADMINISTERED', 'ATTENTION', 'ENTERED_IN_ERROR', 'DELAYED'];

/** Chronological record grouped by day, filterable by category; every entry shows time, author and institution. */
export function TimelineTab({ patientId }: { patientId: string }) {
  const { t, tm, locale } = useI18n();
  const [cat, setCat] = useState<'all' | TimelineCategory>('all');
  const q = useQuery({ queryKey: ['patient', patientId, 'timeline', cat], queryFn: () => api().get<{ items: TimelineEvent[] }>(`/patients/${patientId}/timeline`, { category: cat === 'all' ? undefined : cat, limit: 300 }) });
  const dayFmt = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA-u-nu-latn' : locale === 'en' ? 'en-GB' : 'fr-MA', { timeZone: 'Africa/Casablanca', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const groups = new Map<string, TimelineEvent[]>();
  for (const e of q.data?.items ?? []) {
    const k = dayFmt.format(new Date(e.occurredAt));
    groups.set(k, [...(groups.get(k) ?? []), e]);
  }

  return (
    <Card padded={false}>
      <div className="flex items-center justify-between px-5 py-3 border-b border-ink-100">
        <Segmented size="sm" value={cat} onChange={setCat} items={[
          { value: 'all', label: t('common.all') }, { value: 'clinical', label: t('timeline.cat.clinical') }, { value: 'medication', label: t('timeline.cat.medication') },
          { value: 'laboratory', label: t('timeline.cat.laboratory') }, { value: 'nursing', label: t('timeline.cat.nursing') }, { value: 'stay', label: t('timeline.cat.stay') },
        ]} />
        <span className="text-[12px] text-ink-500 num">{q.data?.items.length ?? ''}</span>
      </div>
      {q.isLoading ? <div className="p-5 space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        : q.isError ? <div className="p-5"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>
        : !groups.size ? <EmptyState icon={<Activity className="h-8 w-8" />} title={t('common.empty')} />
        : (
          <div className="px-5 py-4">
            {[...groups.entries()].map(([day, events]) => (
              <section key={day} className="mb-5 last:mb-0">
                <h3 className="sticky top-0 z-[1] bg-surface/95 backdrop-blur py-1 text-[12px] font-semibold uppercase tracking-[0.05em] text-ink-500 first-letter:uppercase">{day}</h3>
                <ol className="mt-1">
                  {events.map((e) => {
                    const warn = WARN.includes(e.status);
                    const details = e.details as Record<string, unknown>;
                    return (
                      <li key={e.id} className="grid grid-cols-[48px_28px_1fr] gap-3 py-2 border-b border-ink-100/70 last:border-0">
                        <span className="num text-[12.5px] text-ink-500 pt-1">{tm(e.occurredAt)}</span>
                        <span className={cx('h-7 w-7 rounded-md grid place-items-center', warn ? 'bg-warn-50 text-warn-700' : TONE[e.type] ?? 'bg-ink-100 text-ink-700')}>{ICON[e.type] ?? <Activity className="h-4 w-4" />}</span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-[13.5px] font-medium">{e.summary}</span>
                            {e.status !== 'ACTIVE' && <Badge tone={warn ? 'warn' : 'neutral'}>{t(`medadmin.${e.status}` as TranslationKey) === `medadmin.${e.status}` ? e.status : t(`medadmin.${e.status}` as TranslationKey)}</Badge>}
                          </div>
                          <div className="text-[12px] text-ink-500 mt-0.5">
                            {e.actor && <>{e.actor.displayName} · {t(`roles.${e.actor.role}` as TranslationKey)} · </>}{e.hospital ? `${e.hospital.name}, ${e.hospital.city}` : e.organization.name}
                          </div>
                          {typeof details?.reason === 'string' && <p className="text-[12.5px] text-ink-700 mt-1">{t('common.reason')} : {details.reason}</p>}
                          {typeof details?.excerpt === 'string' && <p className="text-[12.5px] text-ink-700 mt-1 line-clamp-2">{details.excerpt}</p>}
                          {!!details?.values && typeof details.values === 'object' && (
                            <p className="text-[12px] text-ink-700 mt-1 num">{Object.entries(details.values as Record<string, number>).map(([k, v]) => `${t(`vitalsShort.${k}` as TranslationKey)} ${v}`).join(' · ')}</p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )}
    </Card>
  );
}
