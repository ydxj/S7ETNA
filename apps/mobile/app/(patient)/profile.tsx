import { LOCALES } from '@s7etna/i18n';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Switch, View } from 'react-native';
import { Lock, LogOut, ShieldCheck, Smartphone } from '@/icons';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, ErrorBox, Header, ListRow, Loading, Row, Screen, Segmented, Txt } from '@/ui';

const c = theme.colors;
type Section = 'account' | 'notifications' | 'privacy' | 'security';
interface Pref { kind: string; inApp: boolean; push: boolean }

export default function Profile() {
  const { t } = useI18n();
  const { user } = useSession();
  const [section, setSection] = useState<Section>('account');
  return (
    <Screen>
      <Header title={user?.displayName ?? ''} subtitle={t('nav.profile')} back={() => router.back()} />
      <Segmented value={section} onChange={setSection} items={[
        { value: 'account', label: t('mx.account') },
        { value: 'notifications', label: t('notifications.title') },
        { value: 'privacy', label: t('mx.privacy') },
        { value: 'security', label: t('mx.security') },
      ]} />
      {section === 'account' && <Account />}
      {section === 'notifications' && <Preferences />}
      {section === 'privacy' && <Privacy />}
      {section === 'security' && <Security />}
    </Screen>
  );
}

function Account() {
  const { t, locale, setLocale } = useI18n();
  const { logout } = useSession();
  const confirmLogout = () => Alert.alert(t('common.logout'), t('mx.logoutConfirm'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.logout'), style: 'destructive', onPress: async () => { await logout(); router.replace('/login'); } },
  ]);
  return (
    <>
      <Card title={t('common.language')}>
        <Row>{LOCALES.map((l) => (
          <Pressable key={l.code} onPress={() => setLocale(l.code)} accessibilityRole="radio" accessibilityState={{ selected: locale === l.code }} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: locale === l.code ? c.teal[500] : c.ink[200], backgroundColor: locale === l.code ? c.teal[50] : c.surface }}>
            <Txt v="h3">{l.label}</Txt>
          </Pressable>
        ))}</Row>
      </Card>
      <Button variant="danger" title={t('common.logout')} icon={<LogOut size={18} color="#fff" />} onPress={confirmLogout} />
    </>
  );
}

function Preferences() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['notification-prefs'], queryFn: () => api().get<Pref[]>('/notifications/preferences') });
  const [err, setErr] = useState<string | null>(null);
  const update = async (p: Pref, patch: Partial<Pref>) => {
    setErr(null);
    const next = { ...p, ...patch };
    qc.setQueryData<Pref[]>(['notification-prefs'], (old) => old?.map((x) => (x.kind === p.kind ? next : x)));
    try {
      await api().request('PUT', '/notifications/preferences', { body: { items: [{ kind: next.kind, inApp: next.inApp, push: next.push }] } });
    } catch (e) {
      setErr(errorMessage(e));
      q.refetch();
    }
  };
  if (q.isLoading) return <Loading />;
  if (q.isError) return <ErrorBox error={q.error} onRetry={() => q.refetch()} />;
  return (
    <Card title={t('mx.notifPrefs')}>
      <Txt v="small">{t('mx.notifPrefsHint')}</Txt>
      {q.data!.map((p, i) => (
        <View key={p.kind} style={{ paddingVertical: 8, gap: 6, borderBottomWidth: i === q.data!.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt v="h3" style={{ fontSize: 15, flex: 1 }}>{t(`mx.notifKind.${p.kind}` as never)}</Txt>
            {p.kind === 'SECURITY' && <Badge tone="warn" label={t('mx.mandatory')} />}
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt v="small">{t('mx.inApp')}</Txt>
            <Switch value={p.inApp} disabled={p.kind === 'SECURITY'} onValueChange={(v) => update(p, { inApp: v })} trackColor={{ true: c.teal[400] }} />
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt v="small">{t('mx.push')}</Txt>
            <Switch value={p.push} onValueChange={(v) => update(p, { push: v })} trackColor={{ true: c.teal[400] }} />
          </Row>
        </View>
      ))}
      {err && <Txt v="small" style={{ color: c.critical[700] }}>{err}</Txt>}
      <Txt v="small">{t('mx.pushNote')}</Txt>
    </Card>
  );
}

function Privacy() {
  const { t, dt } = useI18n();
  const consents = useQuery({ queryKey: ['me', 'consents'], queryFn: () => api().get<{ current: Record<string, { granted: boolean }> }>('/me/consents') });
  const history = useQuery({ queryKey: ['me', 'access'], queryFn: () => api().get<{ at: string; actor: string; role: string | null; facility: { name: string; city: string } | null; action: string; emergency: boolean }[]>('/me/access-history') });
  const [busy, setBusy] = useState(false);
  const toggle = (granted: boolean) => {
    const apply = async () => {
      setBusy(true);
      try { await api().post('/me/consents', { scope: 'NETWORK_SHARING', granted }); await consents.refetch(); } catch (e) { Alert.alert(t('common.error'), errorMessage(e)); } finally { setBusy(false); }
    };
    if (granted) return apply();
    Alert.alert(t('mx.withdrawConsent'), t('mx.withdrawConsentBody'), [{ text: t('common.cancel'), style: 'cancel' }, { text: t('common.confirm'), style: 'destructive', onPress: apply }]);
  };
  return (
    <>
      <Card title={t('mobile.consents')}>
        {consents.isLoading ? <Loading /> : (
          <>
            <Row style={{ justifyContent: 'space-between' }}><Txt style={{ flex: 1 }}>{t('patient.networkConsent')}</Txt><Switch disabled={busy} value={!!consents.data?.current.NETWORK_SHARING?.granted} onValueChange={toggle} trackColor={{ true: c.teal[400] }} /></Row>
            <Txt v="small">{t('register.consentHint')}</Txt>
          </>
        )}
      </Card>
      <Card title={t('mobile.accessHistory')}>
        <Txt v="small">{t('mx.accessHistoryHint')}</Txt>
        {history.isLoading ? <Loading /> : history.isError ? <ErrorBox error={history.error} /> : !history.data?.length ? <Empty title={t('common.empty')} /> : history.data.slice(0, 25).map((h, i) => (
          <ListRow key={i} last={i === Math.min(24, history.data!.length - 1)} tone={h.emergency ? 'crit' : 'teal'} icon={<ShieldCheck size={18} color={h.emergency ? c.critical[700] : c.teal[700]} strokeWidth={1.8} />}
            title={h.actor} subtitle={`${h.role ? t(`roles.${h.role}` as never) : ''}${h.facility ? ` · ${h.facility.name}, ${h.facility.city}` : ''} · ${dt(h.at)}`}
            right={h.emergency ? <Badge tone="crit" label={t('emergency.title')} /> : undefined} />
        ))}
      </Card>
    </>
  );
}

function Security() {
  const { t, dt } = useI18n();
  const devices = useQuery({ queryKey: ['me', 'devices'], queryFn: () => api().get<{ id: string; name: string; platform: string; lastSeenAt: string; revokedAt: string | null }[]>('/me/devices') });
  const revoke = (id: string, name: string) => Alert.alert(t('mx.revokeDevice'), t('mx.revokeDeviceBody', { name }), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('nfc.revoke'), style: 'destructive', onPress: async () => { try { await api().del(`/me/devices/${id}`); devices.refetch(); } catch (e) { Alert.alert(t('common.error'), errorMessage(e)); } } },
  ]);
  return (
    <>
      <Card title={t('mx.appLock')}>
        <ListRow icon={<Lock size={18} color={c.teal[700]} strokeWidth={1.8} />} title={t('mx.biometricLock')} subtitle={t('mobile.lockNotice')} />
        <ListRow last icon={<ShieldCheck size={18} color={c.teal[700]} strokeWidth={1.8} />} title={t('mx.screenshotBlock')} subtitle={t('mx.screenshotBlockHint')} />
      </Card>
      <Card title={t('mobile.devices')}>
        {devices.isLoading ? <Loading /> : devices.isError ? <ErrorBox error={devices.error} /> : !devices.data?.length ? <Empty title={t('common.empty')} /> : devices.data.map((d, i) => (
          <ListRow key={d.id} last={i === devices.data!.length - 1} icon={<Smartphone size={18} color={c.teal[700]} strokeWidth={1.8} />} title={d.name} subtitle={`${d.platform} · ${dt(d.lastSeenAt)}`}
            right={d.revokedAt ? <Badge label={t('nfc.REVOKED')} /> : <Pressable onPress={() => revoke(d.id, d.name)} hitSlop={8}><Txt v="small" style={{ color: c.critical[700], fontWeight: '600' }}>{t('nfc.revoke')}</Txt></Pressable>} />
        ))}
      </Card>
    </>
  );
}
