import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Timeline } from '@/components/Timeline';
import { AlertTriangle, FileText, FlaskConical } from '@/icons';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, ErrorBox, Field, Header, ListRow, Loading, Row, Screen, Segmented, Txt, VerificationBadge } from '@/ui';

const c = theme.colors;
type Tab = 'summary' | 'medications' | 'labs' | 'documents' | 'hospital' | 'timeline';
const TABS: Tab[] = ['summary', 'medications', 'labs', 'documents', 'hospital', 'timeline'];

export default function Record() {
  usePreventScreenCapture();
  const { t } = useI18n();
  const id = useSession().user!.patientId!;
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>('summary');
  useEffect(() => {
    if (params.tab && TABS.includes(params.tab as Tab)) setTab(params.tab as Tab);
  }, [params.tab]);
  return (
    <Screen>
      <Header title={t('nav.record')} />
      <Segmented value={tab} onChange={setTab} items={[
        { value: 'summary', label: t('patient.summary') },
        { value: 'medications', label: t('mx.prescriptions') },
        { value: 'labs', label: t('patient.labs') },
        { value: 'documents', label: t('mx.documents') },
        { value: 'hospital', label: t('patient.hospitalizations') },
        { value: 'timeline', label: t('patient.timeline') },
      ]} />
      {tab === 'summary' && <Summary id={id} />}
      {tab === 'medications' && <Medications id={id} />}
      {tab === 'labs' && <Labs id={id} />}
      {tab === 'documents' && <Documents id={id} />}
      {tab === 'hospital' && <Hospital id={id} />}
      {tab === 'timeline' && <Timeline id={id} />}
    </Screen>
  );
}

interface SummaryData {
  bloodType?: { value: string; verification: string } | null;
  clinical: { allergies: { id: string; substance: string; reaction: string | null; verification: string; severity: string }[]; conditions: { id: string; name: string; verification: string }[] } | null;
}

function Summary({ id }: { id: string }) {
  const { t } = useI18n();
  const q = useQuery({ queryKey: ['patient', id, 'summary'], queryFn: () => api().get<SummaryData>(`/patients/${id}/summary`) });
  const [allergy, setAllergy] = useState('');
  const [correction, setCorrection] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string; where: 'allergy' | 'correction' } | null>(null);
  const [busy, setBusy] = useState<'allergy' | 'correction' | null>(null);
  const submit = async (where: 'allergy' | 'correction') => {
    setBusy(where);
    setMsg(null);
    try {
      if (where === 'allergy') {
        await api().post('/me/allergies', { substance: allergy.trim() });
        setAllergy('');
        await q.refetch();
        setMsg({ kind: 'ok', text: t('mx.allergyReported'), where });
      } else {
        await api().post('/me/corrections', { resourceType: 'GENERAL', message: correction.trim() });
        setCorrection('');
        setMsg({ kind: 'ok', text: t('mx.correctionSent'), where });
      }
    } catch (e) {
      setMsg({ kind: 'err', text: errorMessage(e), where });
    } finally {
      setBusy(null);
    }
  };
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const cl = q.data!.clinical;
  const note = (where: 'allergy' | 'correction') => msg?.where === where && <Txt v="small" style={{ color: msg.kind === 'ok' ? c.success[700] : c.critical[700] }}>{msg.text}</Txt>;
  return (
    <>
      <Card title={t('patient.allergies')}>
        {cl?.allergies.length ? cl.allergies.map((a) => (
          <View key={a.id} style={{ gap: 4, borderBottomWidth: 1, borderBottomColor: c.border, paddingBottom: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}><Row style={{ gap: 6, flex: 1 }}><AlertTriangle size={16} color={c.critical[700]} /><Txt v="h3">{a.substance}</Txt></Row><VerificationBadge v={a.verification} /></Row>
            {a.reaction && <Txt v="small">{a.reaction}</Txt>}
          </View>
        )) : <Empty title={t('patient.noAllergies')} hint={t('patient.allergiesUnknown')} />}
        <Field label={t('mx.reportAllergy')} hint={t('mx.reportAllergyHint')} value={allergy} onChangeText={setAllergy} maxLength={120} />
        {note('allergy')}
        <Button variant="secondary" title={t('common.submit')} disabled={allergy.trim().length < 2} loading={busy === 'allergy'} onPress={() => submit('allergy')} />
      </Card>
      <Card title={t('patient.conditions')}>
        {cl?.conditions.length ? cl.conditions.map((x) => <Row key={x.id} style={{ justifyContent: 'space-between' }}><Txt v="h3" style={{ flex: 1 }}>{x.name}</Txt><VerificationBadge v={x.verification} /></Row>) : <Empty title={t('common.empty')} />}
      </Card>
      {q.data!.bloodType && <Card title={t('patient.bloodType')}><Row><Txt v="h2">{q.data!.bloodType.value}</Txt><VerificationBadge v={q.data!.bloodType.verification} /></Row><Txt v="small">{t('patient.bloodTypeNote')}</Txt></Card>}
      <Card title={t('mobile.requestCorrection')}>
        <Txt v="small">{t('mx.correctionHint')}</Txt>
        <Field label={t('common.details')} multiline value={correction} onChangeText={setCorrection} maxLength={1000} />
        {note('correction')}
        <Button variant="secondary" title={t('common.submit')} disabled={correction.trim().length < 10} loading={busy === 'correction'} onPress={() => submit('correction')} />
      </Card>
    </>
  );
}

interface Rx { id: string; status: string; signedAt: string; prescriberName: string; items: { id: string; doseAmount: string; doseUnit: string; route: string; timesOfDay: string[]; durationDays: number; endDate: string; instructions: string | null; medication: { name: string; strength: string } }[] }

function Medications({ id }: { id: string }) {
  const { t, d } = useI18n();
  const [filter, setFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const q = useQuery({ queryKey: ['patient', id, 'prescriptions'], queryFn: () => api().get<Rx[]>(`/patients/${id}/prescriptions`) });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data!.filter((rx) => filter === 'ALL' || rx.status === 'ACTIVE');
  return (
    <>
      <Segmented value={filter} onChange={setFilter} items={[{ value: 'ACTIVE', label: t('mx.activeRx') }, { value: 'ALL', label: t('mx.allRx') }]} />
      {!rows.length ? <Empty title={filter === 'ACTIVE' ? t('mx.noActiveRx') : t('common.empty')} /> : rows.map((rx) => (
        <Card key={rx.id} title={`${rx.prescriberName} · ${d(rx.signedAt)}`} right={<Badge tone={rx.status === 'ACTIVE' ? 'teal' : 'neutral'} label={t(`mx.rxStatus.${rx.status}` as never)} />}>
          {rx.items.map((i) => (
            <View key={i.id} style={{ gap: 2 }}>
              <Txt v="h3">{i.medication.name} {i.medication.strength}</Txt>
              <Txt v="muted">{i.doseAmount} {i.doseUnit} · {t(`mx.route.${i.route}` as never)} · {i.timesOfDay.join(' · ')}</Txt>
              <Txt v="small">{t('mx.duration', { n: i.durationDays })} · {t('mx.until', { date: d(i.endDate) })}</Txt>
              {i.instructions && <Txt v="small" style={{ color: c.ink[700] }}>{i.instructions}</Txt>}
            </View>
          ))}
        </Card>
      ))}
    </>
  );
}

interface LabOrder { id: string; status: string; requestedAt: string; validatedAt: string | null; tests: { name: string }[]; results: { id: string; testName: string; value: string; unit: string | null; referenceRange: string | null; flag: string }[] }

function Labs({ id }: { id: string }) {
  const { t, d } = useI18n();
  const q = useQuery({ queryKey: ['patient', id, 'labs'], queryFn: () => api().get<LabOrder[]>(`/patients/${id}/lab-orders`) });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty title={t('mx.noLabs')} />;
  return (
    <>
      <Txt v="small">{t('mx.labsNote')}</Txt>
      {q.data.map((o) => (
        <Card key={o.id} title={d(o.validatedAt ?? o.requestedAt)} right={o.status !== 'VALIDATED' ? <Badge tone="warn" label={t('mx.labPending')} /> : undefined}>
          {o.status !== 'VALIDATED' ? <Txt v="muted">{o.tests.map((x) => x.name).join(', ')}</Txt> : o.results.map((r) => (
            <Row key={r.id} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Txt>{r.testName}</Txt>{r.referenceRange && <Txt v="small">{t('lab.reference')} : {r.referenceRange}</Txt>}</View>
              <View style={{ alignItems: 'flex-end' }}>
                <Txt v="mono" style={r.flag !== 'NORMAL' ? { color: c.critical[700], fontWeight: '700' } : undefined}>{r.value} {r.unit ?? ''}</Txt>
                {r.flag !== 'NORMAL' && <Txt v="small" style={{ color: c.critical[700] }}>{t('mx.outOfRange')}</Txt>}
              </View>
            </Row>
          ))}
        </Card>
      ))}
    </>
  );
}

interface Doc { id: string; title: string; category: string; mimeType: string; sizeBytes: number; createdAt: string }

function Documents({ id }: { id: string }) {
  const { t, d } = useI18n();
  const q = useQuery({ queryKey: ['patient', id, 'documents'], queryFn: () => api().get<Doc[]>(`/patients/${id}/documents`) });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty title={t('mx.noDocuments')} />;
  return (
    <>
      <Card>
        {q.data.map((doc, i) => (
          <ListRow key={doc.id} last={i === q.data!.length - 1} icon={doc.category === 'LAB_REPORT' ? <FlaskConical size={18} color={c.teal[700]} strokeWidth={1.8} /> : <FileText size={18} color={c.teal[700]} strokeWidth={1.8} />}
            title={doc.title} subtitle={`${t(`mx.docCat.${doc.category}` as never)} · ${d(doc.createdAt)} · ${Math.max(1, Math.round(doc.sizeBytes / 1024))} Ko`} />
        ))}
      </Card>
      <Txt v="small">{t('mx.documentsNote')}</Txt>
    </>
  );
}

interface Adm { id: string; status: string; admittedAt: string; dischargedAt: string | null; hospital: { name: string; city: string }; department: string; discharge: { treatmentSummary: string; recommendations: string; followUp: string | null; dietaryInstructions: string | null } | null }

function Hospital({ id }: { id: string }) {
  const { t, d } = useI18n();
  const q = useQuery({ queryKey: ['patient', id, 'admissions'], queryFn: () => api().get<Adm[]>(`/patients/${id}/admissions`) });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data?.length) return <Empty title={t('mx.noStays')} />;
  return <>{q.data.map((a) => (
    <Card key={a.id} title={`${a.hospital.name} · ${a.department}`} right={<Badge tone={a.status === 'ADMITTED' ? 'teal' : 'neutral'} label={t(`mx.admStatus.${a.status}` as never)} />}>
      <Txt v="small">{d(a.admittedAt)}{a.dischargedAt ? ` → ${d(a.dischargedAt)}` : ''}</Txt>
      {a.discharge && (
        <View style={{ gap: 6 }}>
          <Txt v="label">{t('admissions.summary')}</Txt>
          <Txt>{a.discharge.treatmentSummary}</Txt>
          <Txt v="label">{t('admissions.recommendations')}</Txt>
          <Txt>{a.discharge.recommendations}</Txt>
          {a.discharge.dietaryInstructions && <><Txt v="label">{t('clinical.dietary')}</Txt><Txt>{a.discharge.dietaryInstructions}</Txt></>}
          {a.discharge.followUp && <><Txt v="label">{t('clinical.followUp')}</Txt><Txt>{a.discharge.followUp}</Txt></>}
        </View>
      )}
    </Card>
  ))}</>;
}
