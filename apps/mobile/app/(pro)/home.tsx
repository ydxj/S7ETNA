import type { PatientIdentity } from '@s7etna/shared-types';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Activity, AlertTriangle, Bell, ClipboardList, Droplet, FlaskConical, NotebookPen, Pill, ScanLine, Stethoscope } from '@/icons';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, ErrorBox, Header, IconButton, ListRow, Loading, Row, Screen, Segmented, Stat, Txt } from '@/ui';

const c = theme.colors;
const openPatient = (id: string, tab?: string) => router.push({ pathname: '/(pro)/patient/[id]', params: tab ? { id, tab } : { id } });
const name = (p: PatientIdentity) => `${p.firstName} ${p.lastName}`;

export default function ProHome() {
  const { t, d } = useI18n();
  const { user } = useSession();
  const notifs = useQuery({ queryKey: ['notifications'], queryFn: () => api().get<{ unread: number }>('/notifications') });
  return (
    <Screen>
      <Header
        subtitle={`${user?.membership?.hospitalName ?? ''}${user?.membership?.departmentName ? ` · ${user.membership.departmentName}` : ''} · ${d(new Date())}`}
        title={t('dashboard.greeting', { name: user?.displayName ?? '' })}
        right={<IconButton label={t('notifications.title')} count={notifs.data?.unread} icon={<Bell size={20} color={c.ink[700]} strokeWidth={1.8} />} onPress={() => router.push('/(pro)/notifications')} />}
      />
      <Button title={user?.role === 'NURSE' ? t('mx.identifyAtBedside') : t('mobile.scanPatient')} icon={<ScanLine size={18} color="#fff" />} onPress={() => router.push('/(pro)/scan')} />
      {user?.role === 'NURSE' ? <NurseHome /> : user?.role === 'DOCTOR' ? <DoctorHome /> : <Card><Txt v="muted">{t('mx.roleDesktopOnly')}</Txt></Card>}
    </Screen>
  );
}

/* ───────── Doctor ───────── */

interface DoctorWs {
  inpatients: { admissionId: string; patient: PatientIdentity; department: string; bed: string | null; reason: string | null; dayOfStay: number; allergies: { substance: string }[]; abnormalVitals: string[] }[];
  schedule: { id: string; startsAt: string; reason: string; status: string; patient: PatientIdentity }[];
  resultsToValidate: { id: string; patient: PatientIdentity; resultedAt: string; priority: string; abnormal: number; tests: string[] }[];
  recentConsultations: { id: string; startedAt: string; chiefComplaint: string; diagnosis: string | null; patient: PatientIdentity }[];
  openConsultations: { id: string; startedAt: string; chiefComplaint: string; patient: PatientIdentity }[];
}

function DoctorHome() {
  const { t, tm, d } = useI18n();
  const q = useQuery({ queryKey: ['workspace', 'doctor'], queryFn: () => api().get<DoctorWs>('/workspace/doctor'), refetchInterval: 60_000 });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const w = q.data!;
  const alerts = w.inpatients.filter((p) => p.abnormalVitals.length);
  const remaining = w.schedule.filter((s) => s.status === 'SCHEDULED' || s.status === 'CHECKED_IN').length;
  return (
    <>
      <Row style={{ gap: 8 }}>
        <Stat label={t('mx.todayConsults')} value={`${remaining}/${w.schedule.length}`} tone="teal" />
        <Stat label={t('mx.inpatients')} value={w.inpatients.length} />
        <Stat label={t('mx.toValidate')} value={w.resultsToValidate.length} tone={w.resultsToValidate.some((r) => r.abnormal) ? 'warn' : undefined} />
      </Row>

      {!!alerts.length && (
        <Card title={t('mx.clinicalAlerts')}>
          {alerts.map((p, i) => (
            <ListRow key={p.admissionId} last={i === alerts.length - 1} tone="warn" icon={<AlertTriangle size={18} color={c.warning[700]} />} onPress={() => openPatient(p.patient.id, 'vitals')}
              title={name(p.patient)} subtitle={`${p.bed ?? p.department} · ${t('mx.abnormal')} : ${p.abnormalVitals.map((v) => t(`vitalsShort.${v}` as never)).join(', ')}`} />
          ))}
        </Card>
      )}

      {!!w.openConsultations.length && (
        <Card title={t('mx.openConsults')}>
          {w.openConsultations.map((e, i) => (
            <ListRow key={e.id} last={i === w.openConsultations.length - 1} icon={<Stethoscope size={18} color={c.teal[700]} />} onPress={() => openPatient(e.patient.id, 'consult')} title={name(e.patient)} subtitle={`${tm(e.startedAt)} · ${e.chiefComplaint}`} right={<Badge tone="warn" label={t('mx.inProgress')} />} />
          ))}
        </Card>
      )}

      <Card title={t('mx.schedule')}>
        {!w.schedule.length ? <Empty title={t('appointments.none')} /> : w.schedule.map((a, i) => (
          <Pressable key={a.id} onPress={() => openPatient(a.patient.id)} accessibilityRole="button" style={{ minHeight: theme.touch, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: i === w.schedule.length - 1 ? 0 : 1, borderBottomColor: c.border, opacity: a.status === 'CANCELLED' || a.status === 'NO_SHOW' ? 0.55 : 1 }}>
            <Txt v="mono" style={{ fontWeight: '700', width: 52 }}>{tm(a.startsAt)}</Txt>
            <View style={{ flex: 1 }}><Txt v="h3" style={{ fontSize: 15 }}>{name(a.patient)}</Txt><Txt v="small" numberOfLines={1}>{a.reason}</Txt></View>
            <Badge tone={a.status === 'CHECKED_IN' ? 'teal' : a.status === 'COMPLETED' ? 'ok' : a.status === 'NO_SHOW' || a.status === 'CANCELLED' ? 'neutral' : 'blue'} label={t(`appointments.${a.status}` as never)} />
          </Pressable>
        ))}
      </Card>

      <Card title={t('mx.myInpatients')}>
        {!w.inpatients.length ? <Empty title={t('mx.noInpatients')} /> : w.inpatients.map((p, i) => (
          <ListRow key={p.admissionId} last={i === w.inpatients.length - 1} onPress={() => openPatient(p.patient.id)}
            icon={<Txt v="mono" style={{ fontSize: 11, fontWeight: '700', color: c.teal[700] }}>{t('mx.day', { n: p.dayOfStay })}</Txt>}
            title={<Row style={{ gap: 6 }}><Txt v="h3" style={{ fontSize: 15 }}>{name(p.patient)}</Txt>{!!p.allergies.length && <AlertTriangle size={14} color={c.critical[700]} />}</Row>}
            subtitle={`${p.bed ?? '—'} · ${p.reason ?? p.department}`} />
        ))}
      </Card>

      <Card title={t('mx.resultsToValidate')}>
        {!w.resultsToValidate.length ? <Empty title={t('mx.nothingToValidate')} /> : w.resultsToValidate.slice(0, 8).map((r, i, all) => (
          <ListRow key={r.id} last={i === all.length - 1} tone={r.abnormal ? 'warn' : 'teal'} icon={<FlaskConical size={18} color={r.abnormal ? c.warning[700] : c.teal[700]} />} onPress={() => openPatient(r.patient.id, 'labs')}
            title={name(r.patient)} subtitle={`${r.tests.slice(0, 4).join(', ')}${r.tests.length > 4 ? '…' : ''} · ${d(r.resultedAt)}`}
            right={r.abnormal ? <Badge tone="warn" label={t('mx.abnormalCount', { n: r.abnormal })} /> : undefined} />
        ))}
        <Txt v="small">{t('mx.validateOnDesktop')}</Txt>
      </Card>

      <Card title={t('mx.recentConsults')}>
        {!w.recentConsultations.length ? <Empty title={t('common.empty')} /> : w.recentConsultations.map((e, i) => (
          <ListRow key={e.id} last={i === w.recentConsultations.length - 1} icon={<ClipboardList size={18} color={c.teal[700]} />} onPress={() => openPatient(e.patient.id, 'timeline')} title={name(e.patient)} subtitle={`${d(e.startedAt)} · ${e.diagnosis ?? e.chiefComplaint}`} />
        ))}
      </Card>
    </>
  );
}

/* ───────── Nurse ───────── */

type TaskType = 'DOSE' | 'VITALS' | 'LAB_SAMPLE' | 'NURSING_NOTE';
interface NursingWs {
  patients: { admissionId: string; patient: PatientIdentity; bed: string | null; reason: string | null; allergies: { substance: string }[]; pendingDoses: number; lastVitalsAt: string | null }[];
  tasks: { id: string; type: TaskType; priority: 'HIGH' | 'MODERATE' | 'LOW'; dueAt: string; patientId: string; label: string; detail?: string }[];
}
const TASK_ICON: Record<TaskType, typeof Pill> = { DOSE: Pill, VITALS: Activity, LAB_SAMPLE: Droplet, NURSING_NOTE: NotebookPen };
const TASK_TAB: Record<TaskType, string> = { DOSE: 'mar', VITALS: 'vitals', LAB_SAMPLE: 'labs', NURSING_NOTE: 'vitals' };

function NurseHome() {
  const { t, tm } = useI18n();
  const [filter, setFilter] = useState<'ALL' | TaskType>('ALL');
  const q = useQuery({ queryKey: ['workspace', 'nursing'], queryFn: () => api().get<NursingWs>('/workspace/nursing'), refetchInterval: 30_000 });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const w = q.data!;
  const byId = new Map(w.patients.map((p) => [p.patient.id, p]));
  const count = (k: TaskType) => w.tasks.filter((x) => x.type === k).length;
  const tasks = w.tasks.filter((x) => filter === 'ALL' || x.type === filter);
  const overdue = w.tasks.filter((x) => x.priority === 'HIGH').length;
  return (
    <>
      <Row style={{ gap: 8 }}>
        <Stat label={t('mx.tasks')} value={w.tasks.length} tone="teal" />
        <Stat label={t('mx.urgentTasks')} value={overdue} tone={overdue ? 'crit' : undefined} />
        <Stat label={t('mx.patients')} value={w.patients.length} />
      </Row>
      <Segmented value={filter} onChange={setFilter} items={[
        { value: 'ALL', label: `${t('mx.all')} · ${w.tasks.length}` },
        { value: 'DOSE', label: `${t('nurse.task.DOSE')} · ${count('DOSE')}` },
        { value: 'VITALS', label: `${t('nurse.task.VITALS')} · ${count('VITALS')}` },
        { value: 'LAB_SAMPLE', label: `${t('nurse.task.LAB_SAMPLE')} · ${count('LAB_SAMPLE')}` },
        { value: 'NURSING_NOTE', label: `${t('nurse.task.NURSING_NOTE')} · ${count('NURSING_NOTE')}` },
      ]} />
      <Card title={t('mx.pendingCare')}>
        {!tasks.length ? <Empty title={t('mx.noTasks')} hint={t('mx.noTasksHint')} /> : tasks.map((task, i) => {
          const p = byId.get(task.patientId);
          const Icon = TASK_ICON[task.type];
          const tone = task.priority === 'HIGH' ? 'crit' : task.priority === 'MODERATE' ? 'warn' : 'teal';
          return (
            <ListRow key={task.id} last={i === tasks.length - 1} tone={tone} onPress={() => openPatient(task.patientId, TASK_TAB[task.type])}
              icon={<Icon size={18} strokeWidth={1.8} color={tone === 'crit' ? c.critical[700] : tone === 'warn' ? c.warning[700] : c.teal[700]} />}
              title={task.label}
              subtitle={`${p ? `${name(p.patient)} · ${p.bed ?? ''}` : ''}${task.detail ? ` · ${task.detail}` : ''}`}
              right={<Txt v="mono" style={{ fontSize: 13, fontWeight: '700', color: tone === 'crit' ? c.critical[700] : c.ink[700] }}>{tm(task.dueAt)}</Txt>} />
          );
        })}
      </Card>
      <Txt v="small">{t('mx.tasksDerived')}</Txt>
    </>
  );
}

