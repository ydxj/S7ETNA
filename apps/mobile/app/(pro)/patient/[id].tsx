import type { AdministrationStatus, MedicationDose, PatientIdentity } from '@s7etna/shared-types';
import { ADMINISTRATION_STATUSES } from '@s7etna/shared-types';
import { displayMedicalId, relativeDue } from '@s7etna/shared-utilities';
import { checkVital, EMERGENCY_REASONS, VITAL_SIGNS, type VitalSignCode } from '@s7etna/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Timeline } from '@/components/Timeline';
import { LabsTab, TreatmentTab } from '@/components/ProRecord';
import { AlertTriangle, ChevronLeft, X } from '@/icons';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useOnline, usePatientRealtime } from '@/lib/realtime';
import { useCan } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Checkbox, Empty, ErrorBox, Field, Loading, Row, Screen, Segmented, Txt, VerificationBadge } from '@/ui';

type Dose = MedicationDose & { version: number };
type Tab = 'summary' | 'mar' | 'vitals' | 'labs' | 'treatment' | 'timeline' | 'consult';
interface Summary {
  patient: PatientIdentity;
  access: { level: string };
  bloodType?: { value: string; verification: string } | null;
  activeAdmission: { department: string; bed: string | null } | null;
  clinical: null | {
    alerts: { kind: string; label: string; severity: string; verification: string }[];
    allergies: { id: string; substance: string; reaction: string | null; severity: string; verification: string }[];
    conditions: { id: string; name: string; severity: string; verification: string }[];
    activeMedications: { id: string; name: string; strength: string; doseAmount: string; doseUnit: string; route: string; timesOfDay: string[] }[];
    latestVitals: Record<string, { value: number; unit: string | null; interpretation: string | null }>;
  };
}

export default function ProPatient() {
  usePreventScreenCapture();
  const { id, tab: initialTab, emergency, method } = useLocalSearchParams<{ id: string; tab?: string; emergency?: string; method?: string }>();
  const { t } = useI18n();
  const isDoctor = useCan('encounter.create');
  const canMar = useCan('medadmin.record');
  const [tab, setTab] = useState<Tab>((initialTab as Tab) ?? (canMar ? 'mar' : 'summary'));
  const q = useQuery({ queryKey: ['patient', id, 'summary'], enabled: emergency !== '1', queryFn: () => api().get<Summary>(`/patients/${id}/summary`) });
  usePatientRealtime(q.data ? id : undefined);

  if (emergency === '1') return <EmergencyFlow patientId={id} />;
  if (q.isLoading) return <Screen><Loading /></Screen>;
  if (q.isError) return <Screen><ErrorBox error={q.error} onRetry={() => q.refetch()} /><Button variant="ghost" title={t('common.back')} onPress={() => router.back()} /></Screen>;
  const s = q.data!;
  const items: { value: Tab; label: string }[] = [
    { value: 'summary', label: t('patient.summary') },
    ...(canMar || isDoctor ? [{ value: 'mar' as Tab, label: t('patient.medications') }] : []),
    { value: 'vitals', label: t('patient.vitals') },
    { value: 'labs', label: t('patient.labs') },
    ...(isDoctor ? [{ value: 'treatment' as Tab, label: t('mx.treatments') }] : []),
    { value: 'timeline', label: t('patient.timeline') },
    ...(isDoctor ? [{ value: 'consult' as Tab, label: t('patient.consultations') }] : []),
  ];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <BackLink />
      <Header s={s} />
      <Segmented value={tab} onChange={setTab} items={items} />
      {tab === 'summary' && <SummaryView s={s} />}
      {tab === 'mar' && <Mar patientId={id} s={s} method={method} canAdminister={canMar} />}
      {tab === 'vitals' && <Vitals patientId={id} s={s} />}
      {tab === 'labs' && <LabsTab patientId={id} canOrder={isDoctor} />}
      {tab === 'treatment' && <TreatmentTab patientId={id} />}
      {tab === 'timeline' && <Timeline id={id} />}
      {tab === 'consult' && <Consult patientId={id} />}
    </Screen>
  );
}

function Header({ s }: { s: Summary }) {
  const { t, d } = useI18n();
  const p = s.patient;
  const alerts = s.clinical?.alerts ?? [];
  return (
    <Card style={{ gap: 8 }}>
      <Row>
        <View style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: theme.colors.teal[600], alignItems: 'center', justifyContent: 'center' }}><Txt style={{ color: '#fff', fontWeight: '700', fontSize: 18 }}>{p.photoInitials}</Txt></View>
        <View style={{ flex: 1 }}>
          <Txt v="h2">{p.firstName} {p.lastName}</Txt>
          <Txt v="mono" style={{ fontSize: 14 }}>{displayMedicalId(p.medicalId)} · {d(p.dateOfBirth)}</Txt>
          {s.activeAdmission && <Txt v="small">{s.activeAdmission.department} · {s.activeAdmission.bed}</Txt>}
        </View>
      </Row>
      {s.clinical && (alerts.length ? (
        <View style={{ backgroundColor: theme.colors.critical[50], borderRadius: 8, padding: 10, gap: 4 }}>
          {alerts.map((a, i) => <Row key={i} style={{ justifyContent: 'space-between' }}><Row style={{ gap: 6, flex: 1 }}><AlertTriangle size={16} color={theme.colors.critical[700]} /><Txt style={{ color: theme.colors.critical[700], fontWeight: '700', flex: 1 }}>{a.label}</Txt></Row><VerificationBadge v={a.verification} /></Row>)}
        </View>
      ) : <Txt v="small">{t('patient.noAllergies')} — {t('patient.allergiesUnknown')}</Txt>)}
    </Card>
  );
}

function SummaryView({ s }: { s: Summary }) {
  const { t } = useI18n();
  const c = s.clinical;
  if (!c) return <Empty title={t('common.permissionDenied')} />;
  return (
    <>
      <Card title={t('patient.conditions')}>{c.conditions.length ? c.conditions.map((x) => <Row key={x.id} style={{ justifyContent: 'space-between' }}><Txt style={{ flex: 1 }}>{x.name}</Txt><VerificationBadge v={x.verification} /></Row>) : <Empty title={t('common.empty')} />}</Card>
      <Card title={t('patient.medications')}>{c.activeMedications.length ? c.activeMedications.map((m) => <View key={m.id}><Txt v="h3" style={{ fontSize: 15 }}>{m.name} {m.strength}</Txt><Txt v="small">{m.doseAmount} {m.doseUnit} · {t(`mx.route.${m.route}` as never)} · {m.timesOfDay.join(' · ')}</Txt></View>) : <Empty title={t('common.empty')} />}</Card>
      {s.bloodType && <Card title={t('patient.bloodType')}><Row><Txt v="h2">{s.bloodType.value}</Txt><VerificationBadge v={s.bloodType.verification} /></Row><Txt v="small">{t('patient.bloodTypeNote')}</Txt></Card>}
    </>
  );
}

/* ───────── Medication administration ───────── */

function Mar({ patientId, s, method, canAdminister }: { patientId: string; s: Summary; method?: string; canAdminister: boolean }) {
  const { t, tm } = useI18n();
  const q = useQuery({ queryKey: ['patient', patientId, 'doses'], queryFn: () => api().get<Dose[]>(`/patients/${patientId}/doses`), refetchInterval: 60_000 });
  const [dose, setDose] = useState<Dose | null>(null);
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} />;
  if (!q.data!.length) return <Empty title={t('medadmin.noDoses')} />;
  return (
    <>
      {q.data!.map((d) => {
        const due = relativeDue(d.scheduledAt);
        const tone = d.administration ? 'neutral' : due === 'OVERDUE' ? 'crit' : due === 'DUE' ? 'warn' : 'teal';
        return (
          <Card key={d.id} style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Txt v="mono" style={{ fontSize: 22, fontWeight: '700' }}>{tm(d.scheduledAt)}</Txt>
              {d.administration ? <Badge tone={d.administration.status === 'ADMINISTERED' ? 'ok' : 'warn'} label={t(`medadmin.${d.administration.status}` as never)} /> : <Badge tone={tone} label={t(due === 'OVERDUE' ? 'medadmin.overdue' : due === 'DUE' ? 'medadmin.due' : 'medadmin.upcoming')} />}
            </Row>
            <Txt v="h3">{d.medicationName}</Txt>
            <Txt v="muted">{d.doseAmount} {d.doseUnit} · {d.route} · {d.prescriber}</Txt>
            {d.instructions && <Txt v="small">{d.instructions}</Txt>}
            {d.warnings.length > 0 && <Badge tone="crit" label={`${t('clinical.allergyWarning')}: ${d.warnings.map((w) => w.split('|')[1]).join(', ')}`} />}
            {d.administration ? <Txt v="small">{d.administration.nurse} · {tm(d.administration.occurredAt)}{d.administration.reason ? ` · ${d.administration.reason}` : ''}</Txt> : canAdminister && <Button title={t('medadmin.record')} onPress={() => setDose(d)} />}
          </Card>
        );
      })}
      {dose && <AdministerModal dose={dose} s={s} method={method} onClose={() => setDose(null)} />}
    </>
  );
}

function AdministerModal({ dose, s, method, onClose }: { dose: Dose; s: Summary; method?: string; onClose(): void }) {
  const { t, dt, dir } = useI18n();
  const online = useOnline();
  const qc = useQueryClient();
  const [checks, setChecks] = useState({ patient: false, medication: false, dose: false, route: false, time: false });
  const [status, setStatus] = useState<AdministrationStatus>('ADMINISTERED');
  const [reason, setReason] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const administered = status === 'ADMINISTERED';
  const warnCodes = dose.warnings.map((w) => w.split('|')[0]);
  const ready = online && (administered ? Object.values(checks).every(Boolean) && (!warnCodes.length || ack) : checks.patient && reason.trim().length >= 3);

  /** Explicit two-step confirmation; never auto-submitted, never queued offline. */
  const confirm = () => Alert.alert(t('common.confirm'), `${t(`medadmin.${status}` as never)} — ${dose.medicationName}`, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.confirm'), onPress: submit },
  ]);
  const submit = async () => {
    setBusy(true);
    try {
      await api().post('/medication-administrations', {
        doseId: dose.id, doseVersion: dose.version, status, occurredAt: new Date().toISOString(),
        doseGiven: administered ? Number(dose.doseAmount) : undefined, routeGiven: administered ? dose.route : undefined,
        reason: reason.trim() || undefined, checks, acknowledgedWarnings: ack ? warnCodes : [], identificationMethod: method ?? 'NONE', confirm: true,
      });
      qc.invalidateQueries({ queryKey: ['patient', s.patient.id] });
      qc.invalidateQueries({ queryKey: ['worklist'] });
      onClose();
    } catch (e) {
      if (e instanceof ApiRequestError && (e.code === 'DOSE_ALREADY_RECORDED' || e.code === 'STALE_VERSION')) {
        Alert.alert(t('medadmin.alreadyRecorded'));
        qc.invalidateQueries({ queryKey: ['patient', s.patient.id] });
        onClose();
      } else Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const chk = (k: keyof typeof checks, label: string, hint: string) => <Checkbox checked={checks[k]} onChange={(v) => setChecks({ ...checks, [k]: v })} label={label} hint={hint} />;

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg, direction: dir }}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 10 }}>
          <Txt v="h2">{t('medadmin.verify')}</Txt>
          {chk('patient', t('medadmin.rightPatient'), `${s.patient.firstName} ${s.patient.lastName} · ${s.patient.medicalId}`)}
          {chk('medication', t('medadmin.rightDrug'), `${dose.medicationName} (${dose.activeIngredient})`)}
          {chk('dose', t('medadmin.rightDose'), `${dose.doseAmount} ${dose.doseUnit}`)}
          {chk('route', t('medadmin.rightRoute'), t(`mx.route.${dose.route}` as never))}
          {chk('time', t('medadmin.rightTime'), dt(dose.scheduledAt))}
          {warnCodes.length > 0 && <Checkbox checked={ack} onChange={setAck} label={`${t('clinical.allergyWarning')} : ${dose.warnings.map((w) => w.split('|')[1]).join(', ')}`} hint={t('clinical.acknowledge')} />}
          <Txt v="label">{t('medadmin.outcome')}</Txt>
          <Row style={{ flexWrap: 'wrap' }}>
            {ADMINISTRATION_STATUSES.map((st) => (
              <Pressable key={st} onPress={() => setStatus(st)} style={{ paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: status === st ? theme.colors.teal[500] : theme.colors.ink[200], backgroundColor: status === st ? theme.colors.teal[50] : theme.colors.surface }}>
                <Txt v="small" style={{ fontWeight: '600', color: theme.colors.ink[900] }}>{t(`medadmin.${st}` as never)}</Txt>
              </Pressable>
            ))}
          </Row>
          <Field label={t('common.reason')} value={reason} onChangeText={setReason} multiline error={!administered && reason.trim().length < 3 ? t('medadmin.reasonRequired') : undefined} />
          {!online && <Txt style={{ color: theme.colors.warning[700] }}>{t('common.offline')}</Txt>}
          <Txt v="small">{t('medadmin.disclaimer')}</Txt>
          <Button title={`${t('common.confirm')} — ${t(`medadmin.${status}` as never)}`} disabled={!ready} loading={busy} onPress={confirm} />
          <Button variant="ghost" title={t('common.cancel')} onPress={onClose} />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

/* ───────── Vital signs ───────── */

const CODES: VitalSignCode[] = ['HEART_RATE', 'SYSTOLIC_BP', 'DIASTOLIC_BP', 'TEMPERATURE', 'SPO2', 'RESPIRATORY_RATE', 'PAIN_SCORE'];

function Vitals({ patientId, s }: { patientId: string; s: Summary }) {
  const { t } = useI18n();
  const canRecord = useCan('observation.create');
  const online = useOnline();
  const qc = useQueryClient();
  const [vals, setVals] = useState<Partial<Record<VitalSignCode, string>>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(vals).filter(([, v]) => v) as [VitalSignCode, string][];
  const invalid = entries.some(([c, v]) => checkVital(c, Number(v.replace(',', '.'))) === 'INVALID');
  const latest = s.clinical?.latestVitals ?? {};
  const save = async () => {
    setBusy(true);
    try {
      const r = await api().post<{ abnormal: string[] }>('/observations', { patientId, vitals: entries.map(([code, v]) => ({ code, value: Number(v.replace(',', '.')) })), note: note || undefined });
      setVals({});
      setNote('');
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      Alert.alert(t('common.success'), r.abnormal.length ? `${t('vitals.outOfRange')}: ${r.abnormal.map((c) => t(`vitals.${c}` as never)).join(', ')}` : undefined);
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Card title={t('vitals.title')}>
        <Row style={{ flexWrap: 'wrap' }}>
          {CODES.filter((c) => latest[c]).map((c) => (
            <View key={c} style={{ width: '47%', borderWidth: 1, borderColor: latest[c].interpretation === 'ABNORMAL' ? theme.colors.warning[500] : theme.colors.border, borderRadius: 8, padding: 8 }}>
              <Txt v="small">{t(`vitals.${c}` as never)}</Txt>
              <Txt v="mono" style={{ fontSize: 18, fontWeight: '700' }}>{latest[c].value} <Txt v="small">{latest[c].unit}</Txt></Txt>
            </View>
          ))}
          {!Object.keys(latest).length && <Empty title={t('common.empty')} />}
        </Row>
      </Card>
      {canRecord && (
        <Card title={t('vitals.record')}>
          {CODES.map((c) => {
            const v = vals[c];
            const st = v ? checkVital(c, Number(v.replace(',', '.'))) : null;
            return <Field key={c} label={`${t(`vitals.${c}` as never)} (${VITAL_SIGNS[c].unit})`} keyboardType="decimal-pad" value={v ?? ''} onChangeText={(x) => setVals({ ...vals, [c]: x })} error={st === 'INVALID' ? t('vitals.invalid') : undefined} hint={st === 'ABNORMAL' ? t('vitals.outOfRange') : undefined} />;
          })}
          <Field label={t('vitals.nursingNote')} multiline value={note} onChangeText={setNote} />
          <Button title={t('common.save')} loading={busy} disabled={!entries.length || invalid || !online} onPress={save} />
        </Card>
      )}
    </>
  );
}

/* ───────── Doctor consultation (continues seamlessly with desktop) ───────── */

interface Enc { id: string; status: string; type: string; chiefComplaint: string; findings: string | null; treatmentPlan: string | null; followUp: string | null; dietaryInstructions: string | null; practitionerId: string; version: number; diagnoses: { id: string; code: string | null; description: string }[] }

function Consult({ patientId }: { patientId: string }) {
  const { t } = useI18n();
  const online = useOnline();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['patient', patientId, 'consultations'], queryFn: () => api().get<Enc[]>(`/patients/${patientId}/consultations`) });
  const me = useQuery({ queryKey: ['me'], queryFn: () => api().get<{ id: string }>('/auth/me') });
  const enc = q.data?.find((e) => e.status === 'IN_PROGRESS' && e.practitionerId === me.data?.id && e.type !== 'INPATIENT');
  const [cc, setCc] = useState('');
  const [f, setF] = useState({ findings: '', treatmentPlan: '', followUp: '', dietaryInstructions: '' });
  const [dx, setDx] = useState({ code: '', description: '' });
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (enc) setF({ findings: enc.findings ?? '', treatmentPlan: enc.treatmentPlan ?? '', followUp: enc.followUp ?? '', dietaryInstructions: enc.dietaryInstructions ?? '' });
  }, [enc?.id, enc?.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await fn();
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  if (q.isLoading) return <Loading />;
  if (!enc) {
    return (
      <Card title={t('clinical.newConsultation')}>
        <Field label={t('clinical.chiefComplaint')} value={cc} onChangeText={setCc} multiline />
        <Button title={t('common.confirm')} loading={busy} disabled={cc.trim().length < 2 || !online} onPress={() => run(() => api().post('/consultations', { patientId, chiefComplaint: cc }))} />
      </Card>
    );
  }
  return (
    <>
      <Card title={enc.chiefComplaint}>
        <Field label={t('clinical.findings')} multiline value={f.findings} onChangeText={(v) => setF({ ...f, findings: v })} />
        <Field label={t('clinical.plan')} multiline value={f.treatmentPlan} onChangeText={(v) => setF({ ...f, treatmentPlan: v })} />
        <Field label={t('clinical.followUp')} value={f.followUp} onChangeText={(v) => setF({ ...f, followUp: v })} />
        <Field label={t('clinical.dietary')} value={f.dietaryInstructions} onChangeText={(v) => setF({ ...f, dietaryInstructions: v })} hint={t('clinical.dietaryHint')} />
        <Button variant="secondary" title={t('common.save')} loading={busy} disabled={!online} onPress={() => run(() => api().patch(`/consultations/${enc.id}`, { version: enc.version, ...f }))} />
      </Card>
      <Card title={t('clinical.addDiagnosis')}>
        {enc.diagnoses.map((d) => <Badge key={d.id} tone="blue" label={`${d.code ? `${d.code} · ` : ''}${d.description}`} />)}
        <Field label={t('clinical.code')} value={dx.code} onChangeText={(v) => setDx({ ...dx, code: v.toUpperCase() })} autoCapitalize="characters" />
        <Field label={t('clinical.description')} value={dx.description} onChangeText={(v) => setDx({ ...dx, description: v })} />
        <Button variant="secondary" title={t('common.add')} disabled={dx.description.trim().length < 2 || !online} onPress={() => run(async () => { await api().post('/diagnoses', { patientId, encounterId: enc.id, code: dx.code || undefined, description: dx.description }); setDx({ code: '', description: '' }); })} />
      </Card>
      <QuickPrescription patientId={patientId} encounterId={enc.id} />
      <Button title={t('clinical.complete')} loading={busy} disabled={!online} onPress={() => Alert.alert(t('clinical.complete'), '', [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.confirm'), onPress: () => run(async () => { await api().patch(`/consultations/${enc.id}`, { version: enc.version, ...f }).catch(() => undefined); await api().post(`/consultations/${enc.id}/complete`); }) }])} />
    </>
  );
}

function QuickPrescription({ patientId, encounterId }: { patientId: string; encounterId: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [query, setQuery] = useState('');
  const cat = useQuery({ queryKey: ['catalog', query], enabled: query.length >= 2, queryFn: () => api().get<{ id: string; name: string; strength: string; defaultRoute: string }[]>('/medications/catalog', { q: query }) });
  const [med, setMed] = useState<{ id: string; name: string; strength: string; defaultRoute: string } | null>(null);
  const [dose, setDose] = useState('');
  const [unit, setUnit] = useState('mg');
  const [times, setTimes] = useState('08:00, 20:00');
  const [days, setDays] = useState('7');
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const sign = async (ack: string[] = []) => {
    setBusy(true);
    try {
      await api().post('/prescriptions', { patientId, encounterId, acknowledgedWarnings: ack, items: [{ medicationId: med!.id, doseAmount: Number(dose.replace(',', '.')), doseUnit: unit, route: med!.defaultRoute, timesOfDay: times.split(',').map((s) => s.trim()), durationDays: Number(days), instructions: instructions || undefined }] });
      setMed(null); setQuery(''); setDose(''); setInstructions('');
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      Alert.alert(t('common.success'));
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === 'PRESCRIPTION_WARNINGS') {
        const warnings = (e.body as { details?: { warnings: { code: string; message: string }[] } }).details?.warnings ?? [];
        Alert.alert(t('clinical.allergyWarning'), warnings.map((w) => w.message).join('\n'), [
          { text: t('common.cancel'), style: 'cancel' },
          { text: t('clinical.acknowledge'), style: 'destructive', onPress: () => sign(warnings.map((w) => w.code)) },
        ]);
      } else Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Card title={t('clinical.newPrescription')}>
      {med ? (
        <>
          <Row style={{ justifyContent: 'space-between' }}><Txt v="h3">{med.name} {med.strength}</Txt><Pressable onPress={() => setMed(null)} accessibilityLabel={t('common.cancel')} hitSlop={10}><X size={18} color={theme.colors.ink[500]} /></Pressable></Row>
          <Row><View style={{ flex: 1 }}><Field label={t('clinical.dose')} value={dose} onChangeText={setDose} keyboardType="decimal-pad" /></View><View style={{ width: 100 }}><Field label={t('clinical.unit')} value={unit} onChangeText={setUnit} /></View></Row>
          <Field label={t('clinical.times')} value={times} onChangeText={setTimes} hint="HH:mm, HH:mm" />
          <Field label={t('clinical.duration')} value={days} onChangeText={setDays} keyboardType="number-pad" />
          <Field label={t('clinical.instructions')} value={instructions} onChangeText={setInstructions} />
          <Button title={t('clinical.sign')} loading={busy} disabled={!(Number(dose) > 0) || !/^\d{2}:\d{2}(\s*,\s*\d{2}:\d{2})*$/.test(times.trim()) || !(Number(days) >= 1)} onPress={() => sign()} />
        </>
      ) : (
        <>
          <Field label={t('common.search')} value={query} onChangeText={setQuery} />
          {cat.data?.map((m) => <Pressable key={m.id} onPress={() => { setMed(m); setDose(m.strength.replace(/[^\d.,]/g, '')); setUnit(/UI/.test(m.strength) ? 'UI' : 'mg'); }} style={{ minHeight: 44, justifyContent: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.border }}><Txt>{m.name} <Txt v="small">{m.strength}</Txt></Txt></Pressable>)}
        </>
      )}
    </Card>
  );
}

/* ───────── Emergency access ───────── */

function EmergencyFlow({ patientId }: { patientId: string }) {
  const { t, tm } = useI18n();
  const [reason, setReason] = useState<string>('UNCONSCIOUS_PATIENT');
  const [justification, setJustification] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<{ session: { expiresAt: string }; summary: { allergies: { substance: string; severity: string; verification: string; reaction: string | null }[]; allergiesDataNote: string | null; bloodType: { value: string; verification: string; note: string } | null; conditions: { name: string; verification: string }[]; currentMedications: { name: string; dose: string; times: string[] }[]; emergencyContacts: { name: string; relationship: string; phone: string }[]; patient: PatientIdentity } } | null>(null);
  const submit = async () => {
    setBusy(true);
    try {
      const { reauthToken } = await api().post<{ reauthToken: string }>('/auth/reauth', { password });
      setData(await api().post('/emergency-access', { patientId, reason, justification }, { 'X-Reauth-Token': reauthToken }));
    } catch (e) {
      Alert.alert(t('common.error'), e instanceof ApiRequestError && e.code === 'INVALID_CREDENTIALS' ? t('auth.invalid') : errorMessage(e));
    } finally {
      setBusy(false);
      setPassword('');
    }
  };
  if (data) {
    const s = data.summary;
    return (
      <Screen>
        <View style={{ backgroundColor: theme.colors.critical[500], borderRadius: 10, padding: 14 }}><Txt style={{ color: '#fff', fontWeight: '700' }}>{t('emergency.summary')} · {t('emergency.expires', { t: tm(data.session.expiresAt) })}</Txt></View>
        <Txt v="h2">{s.patient.firstName} {s.patient.lastName}</Txt>
        <Card title={t('patient.allergies')}>{s.allergies.length ? s.allergies.map((a) => <Row key={a.substance} style={{ justifyContent: 'space-between' }}><Txt style={{ color: theme.colors.critical[700], fontWeight: '700', flex: 1 }}>{a.substance}</Txt><VerificationBadge v={a.verification} /></Row>) : <Txt style={{ color: theme.colors.warning[700] }}>{s.allergiesDataNote}</Txt>}</Card>
        {s.bloodType && <Card title={t('patient.bloodType')}><Row><Txt v="h2">{s.bloodType.value}</Txt><VerificationBadge v={s.bloodType.verification} /></Row><Txt v="small">{t('patient.bloodTypeNote')}</Txt></Card>}
        <Card title={t('patient.conditions')}>{s.conditions.map((c) => <Row key={c.name} style={{ justifyContent: 'space-between' }}><Txt style={{ flex: 1 }}>{c.name}</Txt><VerificationBadge v={c.verification} /></Row>)}</Card>
        <Card title={t('patient.medications')}>{s.currentMedications.map((m) => <Txt key={m.name}>{m.name} · {m.dose} · {m.times.join(' · ')}</Txt>)}</Card>
        <Card title={t('patient.emergencyContact')}>{s.emergencyContacts.map((c) => <Txt key={c.phone}>{c.name} ({c.relationship}) · {c.phone}</Txt>)}</Card>
        <Txt v="small">{t('emergency.verifiedOnly')}</Txt>
      </Screen>
    );
  }
  return (
    <Screen>
      <BackLink />
      <Txt v="h1" style={{ color: theme.colors.critical[700] }}>{t('emergency.title')}</Txt>
      <Txt v="muted">{t('emergency.warning')}</Txt>
      <Card>
        <Txt v="label">{t('emergency.reason')}</Txt>
        <Row style={{ flexWrap: 'wrap' }}>{EMERGENCY_REASONS.map((r) => <Pressable key={r} onPress={() => setReason(r)} style={{ paddingHorizontal: 12, minHeight: 40, justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: reason === r ? theme.colors.critical[500] : theme.colors.ink[200], backgroundColor: reason === r ? theme.colors.critical[50] : theme.colors.surface }}><Txt v="small" style={{ fontWeight: '600', color: theme.colors.ink[900] }}>{t(`emergency.${r}` as never)}</Txt></Pressable>)}</Row>
        <Field label={t('emergency.justification')} multiline value={justification} onChangeText={setJustification} hint="≥ 15" />
        <Field label={`${t('auth.reauth')} — ${t('auth.password')}`} secureTextEntry value={password} onChangeText={setPassword} />
        <Button variant="danger" title={t('emergency.request')} loading={busy} disabled={justification.trim().length < 15 || !password} onPress={submit} />
      </Card>
    </Screen>
  );
}

function BackLink() {
  const { t, rtl } = useI18n();
  return (
    <Pressable onPress={() => router.back()} accessibilityRole="button" hitSlop={10} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', minHeight: 36 }}>
      <ChevronLeft size={18} color={theme.colors.teal[700]} style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />
      <Txt v="small" style={{ color: theme.colors.teal[700], fontWeight: '600', fontSize: 14 }}>{t('common.back')}</Txt>
    </Pressable>
  );
}
