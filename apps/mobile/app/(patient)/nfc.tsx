import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { CheckCircle2, CreditCard, Inbox, ShieldCheck } from 'lucide-react-native';
import { NfcReader } from '@/components/NfcReader';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, ErrorBox, Field, Header, ListRow, Loading, Row, Screen, Txt } from '@/ui';

const c = theme.colors;
type Status = 'PENDING' | 'ACTIVE' | 'REVOKED' | 'LOST' | 'REPLACED';
interface CardRow { id: string; serial: string; status: Status; issuedAt: string; activatedAt: string | null; revokedAt: string | null; lastUsedAt: string | null; simulated: boolean }
interface RequestRow { id: string; reason: string; note: string | null; status: string; createdAt: string }
const TONE: Record<Status, 'ok' | 'warn' | 'neutral' | 'crit'> = { ACTIVE: 'ok', PENDING: 'warn', LOST: 'crit', REVOKED: 'neutral', REPLACED: 'neutral' };
const REASONS = ['LOST', 'DAMAGED', 'NOT_RECEIVED', 'OTHER'] as const;

/** Patient NFC card management: status, activation by tap, loss report, replacement request. */
export default function MyNfcCard() {
  usePreventScreenCapture();
  const { t, d } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['me', 'nfc'], queryFn: () => api().get<{ cards: CardRow[]; requests: RequestRow[] }>('/me/nfc') });
  const [activating, setActivating] = useState(false);
  const [activationError, setActivationError] = useState<string | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [reason, setReason] = useState<(typeof REASONS)[number]>('LOST');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['me', 'nfc'] }), qc.invalidateQueries({ queryKey: ['me', 'overview'] }), qc.invalidateQueries({ queryKey: ['me', 'cards'] })]);

  const activate = async (credential: string) => {
    setActivating(true);
    setActivationError(null);
    try {
      await api().post('/me/nfc/activate', { credential });
      await refresh();
      Alert.alert(t('nfcx.activated'));
    } catch (e) {
      setActivationError(e instanceof ApiRequestError && e.status === 404 ? t('nfcx.activationFailed') : errorMessage(e));
    } finally {
      setActivating(false);
    }
  };

  const reportLost = (card: CardRow) => Alert.alert(t('mobile.reportLost'), t('nfcx.lostConfirm'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.confirm'), style: 'destructive', onPress: async () => {
      try {
        await api().post(`/nfc/cards/${card.id}/report-lost`);
        await refresh();
        Alert.alert(t('nfcx.lostDone'));
        setRequesting(true);
      } catch (e) {
        Alert.alert(t('common.error'), errorMessage(e));
      }
    } },
  ]);

  const sendRequest = async () => {
    setBusy(true);
    try {
      await api().post('/me/nfc/requests', { reason, note: note.trim() || undefined });
      setRequesting(false);
      setNote('');
      await refresh();
      Alert.alert(t('nfcx.requestSent'));
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  const cancelRequest = (r: RequestRow) => Alert.alert(t('nfcx.cancelRequest'), '', [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.confirm'), onPress: async () => {
      try { await api().post(`/me/nfc/requests/${r.id}/cancel`); await refresh(); } catch (e) { Alert.alert(t('common.error'), errorMessage(e)); }
    } },
  ]);

  if (q.isLoading) return <Screen><Header title={t('nfcx.title')} back={() => router.back()} /><Loading /></Screen>;
  if (q.isError) return <Screen><Header title={t('nfcx.title')} back={() => router.back()} /><ErrorBox error={q.error} onRetry={() => q.refetch()} /></Screen>;
  const { cards, requests } = q.data!;
  const active = cards.find((x) => x.status === 'ACTIVE');
  const pending = cards.find((x) => x.status === 'PENDING');
  const openRequest = requests.find((r) => r.status === 'OPEN');

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title={t('nfcx.title')} back={() => router.back()} />

      {pending && (
        <Card style={{ borderColor: c.warning[500] }}>
          <Row style={{ gap: 8 }}><CreditCard size={20} color={c.warning[700]} /><Txt v="h3">{t('nfcx.pendingTitle')}</Txt></Row>
          <Txt v="muted">{t('nfcx.pendingBody')}</Txt>
          <Txt v="mono" style={{ fontSize: 14 }}>{pending.serial}</Txt>
          <NfcReader actionLabel={t('nfcx.activate')} busy={activating} onCredential={activate} />
          {activationError && <Txt v="small" style={{ color: c.critical[700] }}>{activationError}</Txt>}
        </Card>
      )}

      <Card title={t('nfcx.activeCard')}>
        {active ? (
          <>
            <Row style={{ justifyContent: 'space-between' }}>
              <Row style={{ gap: 8 }}><CheckCircle2 size={20} color={c.success[700]} /><Txt v="mono" style={{ fontWeight: '700' }}>{active.serial}</Txt></Row>
              <Badge tone="ok" label={t('nfc.ACTIVE')} />
            </Row>
            <Txt v="small">{t('nfcx.issuedOn', { date: d(active.activatedAt ?? active.issuedAt) })}{active.lastUsedAt ? ` · ${t('nfcx.lastUsed', { date: d(active.lastUsedAt) })}` : ''}</Txt>
            <Button variant="danger" title={t('mobile.reportLost')} onPress={() => reportLost(active)} />
          </>
        ) : <Empty title={t('nfcx.noActiveCard')} hint={t('nfcx.noActiveCardHint')} />}
      </Card>

      {openRequest ? (
        <Card>
          <Row style={{ gap: 8, alignItems: 'flex-start' }}>
            <Inbox size={18} color={c.teal[700]} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h3" style={{ fontSize: 15 }}>{t('nfcx.requestOpen', { date: d(openRequest.createdAt) })}</Txt>
              <Txt v="small">{t(`nfcx.reason.${openRequest.reason}` as never)}{openRequest.note ? ` · ${openRequest.note}` : ''}</Txt>
            </View>
          </Row>
          <Button variant="ghost" title={t('nfcx.cancelRequest')} onPress={() => cancelRequest(openRequest)} />
        </Card>
      ) : !active && !pending && (
        <Card title={t('nfcx.requestNew')}>
          {!requesting ? <Button variant="secondary" title={t('nfcx.requestNew')} onPress={() => setRequesting(true)} /> : (
            <>
              <Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('nfcx.requestReasonLabel')}</Txt>
              <View style={{ gap: 6 }}>
                {REASONS.map((r) => (
                  <Pressable key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: reason === r }}
                    style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: reason === r ? c.teal[500] : c.ink[200], backgroundColor: reason === r ? c.teal[50] : c.surface }}>
                    <Txt>{t(`nfcx.reason.${r}`)}</Txt>
                  </Pressable>
                ))}
              </View>
              <Field label={t('nfcx.requestNote')} value={note} onChangeText={setNote} maxLength={300} />
              <Row>
                <Button variant="ghost" title={t('common.cancel')} onPress={() => setRequesting(false)} style={{ flex: 1 }} />
                <Button title={t('nfcx.requestSend')} loading={busy} onPress={sendRequest} style={{ flex: 2 }} />
              </Row>
            </>
          )}
        </Card>
      )}

      <Card title={t('nfcx.history')}>
        {!cards.length ? <Empty title={t('nfcx.noCards')} /> : cards.map((x, i) => (
          <ListRow key={x.id} last={i === cards.length - 1} tone={x.status === 'ACTIVE' ? 'teal' : 'ink'} icon={<CreditCard size={18} color={x.status === 'ACTIVE' ? c.teal[700] : c.ink[500]} strokeWidth={1.8} />}
            title={<Txt v="mono" style={{ fontSize: 14 }}>{x.serial}</Txt>} subtitle={t('nfcx.issuedOn', { date: d(x.issuedAt) })}
            right={<Badge tone={TONE[x.status]} label={t(`nfc.${x.status}`)} />} />
        ))}
      </Card>

      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingHorizontal: 4 }}>
        <ShieldCheck size={16} color={c.teal[700]} style={{ marginTop: 2 }} />
        <View style={{ flex: 1, gap: 4 }}><Txt v="small">{t('nfcx.noMedicalData')}</Txt><Txt v="small">{t('nfcx.possessionNote')}</Txt></View>
      </View>
    </Screen>
  );
}
