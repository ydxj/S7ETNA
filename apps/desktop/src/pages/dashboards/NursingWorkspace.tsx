import type { PatientIdentity } from '@s7etna/shared-types';
import type { TranslationKey } from '@s7etna/i18n';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ClipboardPen, Droplets, HeartPulse, Pill, ScanLine } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Avatar, Segmented, SectionTitle, Skeleton } from '@/components/data';
import { Badge, Button, Card, cx, EmptyState, ErrorState } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { VitalsDialog } from '../patient/VitalsTab';

interface Task { id: string; type: 'DOSE' | 'VITALS' | 'LAB_SAMPLE' | 'NURSING_NOTE'; priority: 'HIGH' | 'MODERATE' | 'LOW'; dueAt: string; patientId: string; label: string; detail?: string }
interface NursingWs {
  patients: { admissionId: string; patient: PatientIdentity; department: string; bed: string | null; reason: string; admittedAt: string; allergies: { substance: string; severity: string }[]; pendingDoses: number; lastVitalsAt: string | null }[];
  tasks: Task[];
}

const ICON = { DOSE: Pill, VITALS: HeartPulse, LAB_SAMPLE: Droplets, NURSING_NOTE: ClipboardPen };

export function NursingWorkspace() {
  const { t, tm, d } = useI18n();
  const user = useSession((s) => s.user)!;
  const nav = useNavigate();
  const [filter, setFilter] = useState<'ALL' | Task['type']>('ALL');
  const [vitalsFor, setVitalsFor] = useState<string | null>(null);
  const q = useQuery({ queryKey: ['workspace', 'nursing'], queryFn: () => api().get<NursingWs>('/workspace/nursing'), refetchInterval: 30_000 });
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const w = q.data;
  const pmap = new Map(w?.patients.map((p) => [p.patient.id, p]));
  const tasks = (w?.tasks ?? []).filter((x) => filter === 'ALL' || x.type === filter);
  const count = (ty: Task['type']) => w?.tasks.filter((x) => x.type === ty).length ?? 0;
  const act = (task: Task) => {
    if (task.type === 'VITALS') setVitalsFor(task.patientId);
    else nav(`/patients/${task.patientId}?tab=${task.type === 'DOSE' ? 'medications' : task.type === 'LAB_SAMPLE' ? 'labs' : 'vitals'}`);
  };

  return (
    <>
      <div className="flex items-end justify-between mb-5">
        <div>
          <p className="text-[13px] text-ink-500">{d(new Date())} · {user.membership?.departmentName}</p>
          <h1 className="text-[22px] font-semibold mt-0.5">{t('nurse.title')}</h1>
        </div>
        <Button icon={<ScanLine className="h-4 w-4" />} onClick={() => nav('/identify')}>{t('nurse.identifyBedside')}</Button>
      </div>

      <div className="grid grid-cols-[1fr_380px] gap-5 items-start">
        <Card padded={false}>
          <div className="flex items-center justify-between px-5 py-3 border-b border-ink-100">
            <h2 className="text-[15px] font-semibold">{t('nurse.tasks')} <span className="text-ink-400 num font-normal">{w?.tasks.length ?? ''}</span></h2>
            <Segmented size="sm" value={filter} onChange={setFilter} items={[
              { value: 'ALL', label: t('common.all') }, { value: 'DOSE', label: t('nurse.task.DOSE'), count: count('DOSE') }, { value: 'VITALS', label: t('nurse.task.VITALS'), count: count('VITALS') },
              { value: 'LAB_SAMPLE', label: t('nurse.task.LAB_SAMPLE'), count: count('LAB_SAMPLE') }, { value: 'NURSING_NOTE', label: t('nurse.task.NURSING_NOTE'), count: count('NURSING_NOTE') },
            ]} />
          </div>
          {!w ? <div className="p-5 space-y-3">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div> : !tasks.length ? <EmptyState title={t('nurse.noTasks')} /> : (
            <ul className="divide-y divide-ink-100">
              {tasks.map((task) => {
                const Icon = ICON[task.type];
                const p = pmap.get(task.patientId);
                const late = new Date(task.dueAt).getTime() < Date.now() - 3600000;
                return (
                  <li key={task.id} className="grid grid-cols-[4px_auto_64px_1fr_1fr_auto] items-center gap-4 pe-5 py-2.5">
                    <span className={cx('h-9 rounded-e', task.priority === 'HIGH' ? 'bg-crit-500' : task.priority === 'MODERATE' ? 'bg-warn-500' : 'bg-ink-200')} />
                    <span className={cx('h-8 w-8 rounded-md grid place-items-center', task.type === 'DOSE' ? 'bg-teal-50 text-teal-700' : task.type === 'VITALS' ? 'bg-crit-50 text-crit-700' : task.type === 'LAB_SAMPLE' ? 'bg-blue-50 text-blue-600' : 'bg-ink-100 text-ink-700')}><Icon className="h-4 w-4" /></span>
                    <span className={cx('num text-[13px] font-semibold', late ? 'text-crit-700' : 'text-ink-700')}>{task.type === 'NURSING_NOTE' ? '—' : tm(task.dueAt)}</span>
                    <span className="min-w-0"><span className="block text-[13.5px] font-medium truncate">{task.label}</span><span className="block text-[12px] text-ink-500 truncate">{task.detail}</span></span>
                    <span className="min-w-0 text-[12.5px]"><span className="block truncate">{p ? `${p.patient.firstName} ${p.patient.lastName}` : '—'}</span><span className="block text-ink-500 num">{p?.bed}</span></span>
                    <Button size="sm" variant={task.priority === 'HIGH' ? 'primary' : 'secondary'} onClick={() => act(task)}>{t(`nurse.action.${task.type}` as TranslationKey)}</Button>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <section>
          <SectionTitle sub={`${w?.patients.length ?? 0} ${t('dashboard.inpatients').toLowerCase()}`}>{t('nurse.ward')}</SectionTitle>
          <div className="space-y-2">
            {!w ? <Skeleton className="h-40" /> : w.patients.map((p) => (
              <Link key={p.admissionId} to={`/patients/${p.patient.id}?tab=medications`} className="flex items-center gap-3 rounded-lg border border-ink-100 bg-surface px-3.5 py-2.5 hover:border-teal-300">
                <span className="num text-[12px] font-semibold rounded bg-ink-100 px-1.5 py-1 w-[92px] text-center whitespace-nowrap">{p.bed ?? '—'}</span>
                <Avatar initials={p.patient.photoInitials} size={28} tone="blue" />
                <span className="flex-1 min-w-0"><span className="block text-[13px] font-medium truncate">{p.patient.firstName} {p.patient.lastName}</span><span className="block text-[11.5px] text-ink-500 truncate">{p.reason}</span></span>
                {p.allergies.length > 0 && <AlertTriangle className="h-4 w-4 text-crit-500" aria-label={p.allergies.map((a) => a.substance).join(', ')} />}
                {p.pendingDoses > 0 && <Badge tone="warn">{p.pendingDoses}</Badge>}
              </Link>
            ))}
          </div>
        </section>
      </div>
      {vitalsFor && <VitalsDialog patientId={vitalsFor} onClose={() => { setVitalsFor(null); q.refetch(); }} />}
    </>
  );
}
