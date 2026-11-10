import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Check, FlaskConical, Pill } from '../icons';
import { api, errorMessage } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { useOnline } from '../lib/realtime';
import { theme } from '../theme';
import { Badge, Button, Card, Empty, ErrorBox, Field, ListRow, Loading, Row, Segmented, Txt } from '../ui';

const c = theme.colors;

interface LabOrder {
  id: string; status: string; priority: string; requestedAt: string; validatedAt: string | null; testCodes: string[]; clinicalInfo: string | null;
  requestedByName?: string | null; tests?: { code: string; name: string }[];
  results: { id: string; testName: string; value: string; unit: string | null; referenceRange: string | null; flag: string }[];
}
interface Test { code: string; name: string; unit: string | null }

const STATUS_TONE: Record<string, 'teal' | 'warn' | 'ok' | 'neutral' | 'blue'> = { REQUESTED: 'warn', RECEIVED: 'blue', IN_PROGRESS: 'blue', RESULTED: 'teal', VALIDATED: 'ok', CANCELLED: 'neutral' };

/** Laboratory results for clinicians, with a lab request form for doctors. */
export function LabsTab({ patientId, canOrder }: { patientId: string; canOrder: boolean }) {
  const { t, d } = useI18n();
  const [ordering, setOrdering] = useState(false);
  const q = useQuery({ queryKey: ['patient', patientId, 'labs'], queryFn: () => api().get<LabOrder[]>(`/patients/${patientId}/lab-orders`) });
  return (
    <>
      {canOrder && (ordering ? <LabRequest patientId={patientId} onDone={() => setOrdering(false)} /> : <Button variant="secondary" title={t('mx.newLabRequest')} icon={<FlaskConical size={18} color={c.ink[900]} />} onPress={() => setOrdering(true)} />)}
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : !q.data!.length ? <Empty title={t('mx.noLabs')} /> : q.data!.map((o) => (
        <Card key={o.id} title={`${d(o.requestedAt)}${o.priority === 'URGENT' ? ` · ${t('mx.urgent')}` : ''}`} right={<Badge tone={STATUS_TONE[o.status] ?? 'neutral'} label={t(`mx.labStatus.${o.status}` as never)} />}>
          {o.results.length ? o.results.map((r) => (
            <Row key={r.id} style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}><Txt>{r.testName}</Txt>{r.referenceRange && <Txt v="small">{t('lab.reference')} : {r.referenceRange}</Txt>}</View>
              <Txt v="mono" style={r.flag !== 'NORMAL' ? { color: c.critical[700], fontWeight: '700' } : undefined}>{r.value} {r.unit ?? ''}</Txt>
            </Row>
          )) : <Txt v="muted">{(o.tests?.map((x) => x.name) ?? o.testCodes).join(', ')}</Txt>}
          {o.clinicalInfo && <Txt v="small">{o.clinicalInfo}</Txt>}
          {o.status === 'RESULTED' && <Txt v="small" style={{ color: c.warning[700] }}>{t('mx.awaitingValidation')}</Txt>}
        </Card>
      ))}
    </>
  );
}

function LabRequest({ patientId, onDone }: { patientId: string; onDone(): void }) {
  const { t } = useI18n();
  const online = useOnline();
  const qc = useQueryClient();
  const tests = useQuery({ queryKey: ['lab-tests'], queryFn: () => api().get<Test[]>('/laboratory/tests'), staleTime: 3600_000 });
  const [sel, setSel] = useState<string[]>([]);
  const [priority, setPriority] = useState<'ROUTINE' | 'URGENT'>('ROUTINE');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggle = (code: string) => setSel((s) => (s.includes(code) ? s.filter((x) => x !== code) : [...s, code]));
  const submit = () => Alert.alert(t('mx.confirmLabRequest'), `${sel.length} ${t('mx.tests')} · ${t(`mx.priority.${priority}` as never)}`, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.confirm'), onPress: async () => {
      setBusy(true);
      setErr(null);
      try {
        await api().post('/laboratory/orders', { patientId, testCodes: sel, priority, clinicalInfo: info.trim() || undefined });
        await qc.invalidateQueries({ queryKey: ['patient', patientId] });
        onDone();
      } catch (e) {
        setErr(errorMessage(e));
      } finally {
        setBusy(false);
      }
    } },
  ]);
  return (
    <Card title={t('mx.newLabRequest')}>
      {tests.isLoading ? <Loading /> : tests.isError ? <ErrorBox error={tests.error} /> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {tests.data!.map((x) => {
            const on = sel.includes(x.code);
            return (
              <Pressable key={x.code} onPress={() => toggle(x.code)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 36, borderRadius: 18, borderWidth: 1, borderColor: on ? c.teal[600] : c.ink[200], backgroundColor: on ? c.teal[50] : c.surface }}>
                {on && <Check size={14} color={c.teal[700]} strokeWidth={2.5} />}<Txt v="small" style={{ color: on ? c.teal[800] : c.ink[700], fontWeight: '600' }}>{x.name}</Txt>
              </Pressable>
            );
          })}
        </View>
      )}
      <Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('mx.priorityLabel')}</Txt>
      <Segmented value={priority} onChange={setPriority} items={[{ value: 'ROUTINE', label: t('mx.priority.ROUTINE') }, { value: 'URGENT', label: t('mx.priority.URGENT') }]} />
      <Field label={t('mx.clinicalInfo')} value={info} onChangeText={setInfo} multiline maxLength={1000} />
      {err && <Txt v="small" style={{ color: c.critical[700] }}>{err}</Txt>}
      <Row>
        <Button variant="ghost" title={t('common.cancel')} onPress={onDone} style={{ flex: 1 }} />
        <Button title={t('mx.sendRequest')} disabled={!sel.length || !online} loading={busy} onPress={submit} style={{ flex: 2 }} />
      </Row>
    </Card>
  );
}

interface Rx { id: string; status: string; signedAt: string; prescriberName: string; items: { id: string; doseAmount: string; doseUnit: string; route: string; timesOfDay: string[]; durationDays: number; endDate: string; instructions: string | null; status: string; medication: { name: string; strength: string } }[] }

/** Treatment plan: active and past prescriptions (signed elsewhere or in the consultation tab). */
export function TreatmentTab({ patientId }: { patientId: string }) {
  const { t, d } = useI18n();
  const [filter, setFilter] = useState<'ACTIVE' | 'ALL'>('ACTIVE');
  const q = useQuery({ queryKey: ['patient', patientId, 'prescriptions'], queryFn: () => api().get<Rx[]>(`/patients/${patientId}/prescriptions`) });
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  const rows = q.data!.filter((r) => filter === 'ALL' || r.status === 'ACTIVE');
  return (
    <>
      <Segmented value={filter} onChange={setFilter} items={[{ value: 'ACTIVE', label: t('mx.activeRx') }, { value: 'ALL', label: t('mx.allRx') }]} />
      {!rows.length ? <Empty title={filter === 'ACTIVE' ? t('mx.noActiveRx') : t('common.empty')} hint={t('mx.prescribeFromConsult')} /> : rows.map((rx) => (
        <Card key={rx.id} title={`${rx.prescriberName} · ${d(rx.signedAt)}`} right={<Badge tone={rx.status === 'ACTIVE' ? 'teal' : 'neutral'} label={t(`mx.rxStatus.${rx.status}` as never)} />}>
          {rx.items.map((i, k) => (
            <ListRow key={i.id} last={k === rx.items.length - 1} icon={<Pill size={18} color={c.teal[700]} strokeWidth={1.8} />}
              title={`${i.medication.name} ${i.medication.strength}`}
              subtitle={`${i.doseAmount} ${i.doseUnit} · ${t(`mx.route.${i.route}` as never)} · ${i.timesOfDay.join(' · ')} · ${t('mx.until', { date: d(i.endDate) })}${i.instructions ? `\n${i.instructions}` : ''}`} />
          ))}
        </Card>
      ))}
    </>
  );
}
