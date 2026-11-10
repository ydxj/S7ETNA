import type { PatientIdentity } from '@s7etna/shared-types';
import { displayMedicalId } from '@s7etna/shared-utilities';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { AlertTriangle, Bed, Search } from '@/icons';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, ErrorBox, Header, ListRow, Loading, Row, Screen, Segmented, Txt } from '@/ui';

const c = theme.colors;
const open = (id: string) => router.push({ pathname: '/(pro)/patient/[id]', params: { id } });

export default function Patients() {
  const { user } = useSession();
  return user?.role === 'NURSE' ? <AssignedPatients /> : <PatientSearch />;
}

/* Doctors: search the facility directory. Opening a record still goes through the access policy. */
interface DirRow extends PatientIdentity { lastVisit: string | null; nextAppointment: string | null; admission: { department: string; bed: string | null } | null; highAlerts: number | null }

function PatientSearch() {
  const { t, d, rtl } = useI18n();
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'all' | 'admitted'>('all');
  const [page, setPage] = useState(1);
  useEffect(() => {
    const h = setTimeout(() => { setQ(text.trim()); setPage(1); }, 300);
    return () => clearTimeout(h);
  }, [text]);
  const res = useQuery({
    queryKey: ['directory', q, status, page],
    queryFn: () => api().get<{ items: DirRow[]; total: number; page: number; pageSize: number }>('/patients-directory', { q: q || undefined, status: status === 'admitted' ? 'ADMITTED' : undefined, page, pageSize: 20, sort: q ? 'name' : 'recent' }),
    placeholderData: keepPreviousData,
  });
  const pages = res.data ? Math.max(1, Math.ceil(res.data.total / res.data.pageSize)) : 1;
  return (
    <Screen refreshing={res.isRefetching} onRefresh={() => res.refetch()}>
      <Header title={t('mx.patients')} />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: c.ink[200], borderRadius: 8, backgroundColor: c.surface, paddingHorizontal: 12, minHeight: theme.touch }}>
        <Search size={18} color={c.ink[400]} />
        <TextInput value={text} onChangeText={setText} placeholder={t('mx.searchPlaceholder')} placeholderTextColor={c.ink[400]} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
          style={{ flex: 1, fontSize: 16, color: c.text, textAlign: rtl ? 'right' : 'left' }} accessibilityLabel={t('mx.searchPlaceholder')} />
      </View>
      <Segmented value={status} onChange={(v) => { setStatus(v); setPage(1); }} items={[{ value: 'all', label: t('mx.all') }, { value: 'admitted', label: t('mx.hospitalized') }]} />
      {res.isLoading ? <Loading /> : res.isError ? <ErrorBox error={res.error} onRetry={() => res.refetch()} /> : !res.data!.items.length ? <Empty title={t('mx.noPatientFound')} hint={q ? t('mx.noPatientFoundHint') : undefined} /> : (
        <>
          <Txt v="small">{t('mx.resultsCount', { n: res.data!.total })}</Txt>
          <Card>
            {res.data!.items.map((p, i) => (
              <ListRow key={p.id} last={i === res.data!.items.length - 1} onPress={() => open(p.id)}
                icon={<Txt style={{ fontWeight: '700', color: c.teal[700] }}>{p.firstName[0]}{p.lastName[0]}</Txt>}
                title={<Row style={{ gap: 6 }}><Txt v="h3" style={{ fontSize: 15 }}>{p.firstName} {p.lastName.toUpperCase()}</Txt>{!!p.highAlerts && <AlertTriangle size={14} color={c.critical[700]} />}</Row>}
                subtitle={`${displayMedicalId(p.medicalId)}${p.admission ? ` · ${p.admission.department} ${p.admission.bed ?? ''}` : p.lastVisit ? ` · ${t('mx.lastVisit')} ${d(p.lastVisit)}` : ''}`}
                right={p.admission ? <Badge tone="teal" label={t('mx.hospitalized')} /> : undefined} />
            ))}
          </Card>
          {pages > 1 && (
            <Row style={{ justifyContent: 'space-between' }}>
              <Button variant="secondary" title={t('mx.prev')} disabled={page <= 1} onPress={() => setPage(page - 1)} style={{ flex: 1 }} />
              <Txt v="small" style={{ paddingHorizontal: 12 }}>{page} / {pages}</Txt>
              <Button variant="secondary" title={t('mx.next')} disabled={page >= pages} onPress={() => setPage(page + 1)} style={{ flex: 1 }} />
            </Row>
          )}
        </>
      )}
    </Screen>
  );
}

/* Nurses: the inpatients of their department. */
interface NursingPatients { patients: { admissionId: string; patient: PatientIdentity; bed: string | null; reason: string | null; allergies: { substance: string }[]; pendingDoses: number; lastVitalsAt: string | null }[] }

function AssignedPatients() {
  const { t, tm } = useI18n();
  const { user } = useSession();
  const q = useQuery({ queryKey: ['workspace', 'nursing'], queryFn: () => api().get<NursingPatients>('/workspace/nursing'), refetchInterval: 30_000 });
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title={t('mx.myPatients')} subtitle={user?.membership?.departmentName ?? undefined} />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : !q.data!.patients.length ? <Empty title={t('mx.noInpatients')} /> : (
        <Card>
          {q.data!.patients.map((p, i) => (
            <ListRow key={p.admissionId} last={i === q.data!.patients.length - 1} onPress={() => open(p.patient.id)}
              icon={<Bed size={18} color={c.teal[700]} strokeWidth={1.8} />}
              title={<Row style={{ gap: 6 }}><Txt v="h3" style={{ fontSize: 15 }}>{p.patient.firstName} {p.patient.lastName.toUpperCase()}</Txt>{!!p.allergies.length && <AlertTriangle size={14} color={c.critical[700]} />}</Row>}
              subtitle={`${p.bed ?? '—'} · ${p.reason ?? ''}${p.lastVitalsAt ? ` · ${t('mx.lastVitals')} ${tm(p.lastVitalsAt)}` : ''}`}
              right={p.pendingDoses ? <Badge tone="warn" label={t('mx.dosesPending', { n: p.pendingDoses })} /> : <Badge tone="ok" label={t('mx.upToDate')} />} />
          ))}
        </Card>
      )}
    </Screen>
  );
}
