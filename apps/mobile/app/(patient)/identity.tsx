import type { PatientIdentity } from '@s7etna/shared-types';
import { displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, ErrorBox, Loading, Logo, Row, Screen, Txt } from '@/ui';

interface Qr { payload: string; expiresAt: string; ttlSeconds: number }
interface CardRow { id: string; serial: string; status: string; issuedAt: string }
const CARD_TONE: Record<string, 'ok' | 'warn' | 'neutral' | 'crit'> = { ACTIVE: 'ok', PENDING: 'warn', LOST: 'crit', REVOKED: 'neutral', REPLACED: 'neutral' };

/** The digital medical identity card. The QR holds only a short-lived random token. */
export default function Identity() {
  usePreventScreenCapture(); // a live identification credential is on screen
  const { t, d } = useI18n();
  const { user } = useSession();
  const header = useQuery({ queryKey: ['me', 'overview'], queryFn: () => api().get<{ patient: PatientIdentity }>('/me/overview') });
  const cards = useQuery({ queryKey: ['me', 'nfc'], enabled: !!user?.patientId, queryFn: () => api().get<{ cards: CardRow[] }>('/me/nfc') });
  const [qr, setQr] = useState<Qr | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [left, setLeft] = useState(0);

  const refresh = useCallback(async () => {
    setError(null);
    try {
      setQr(await api().post<Qr>('/qr/credentials'));
    } catch (e) {
      setError(e);
    }
  }, []);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => {
    if (!qr) return;
    const tick = () => {
      const s = Math.max(0, Math.round((new Date(qr.expiresAt).getTime() - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) refresh(); // rotate automatically
    };
    tick();
    const h = setInterval(tick, 1000);
    return () => clearInterval(h);
  }, [qr, refresh]);

  const p = header.data?.patient;
  const shown = cards.data?.cards.find((c) => c.status === 'PENDING') ?? cards.data?.cards.find((c) => c.status === 'ACTIVE');
  return (
    <Screen>
      <Txt v="h1">{t('qr.title')}</Txt>
      <View style={{ backgroundColor: theme.colors.surface, borderRadius: 16, borderWidth: 1, borderColor: theme.colors.border, overflow: 'hidden' }}>
        <View style={{ backgroundColor: theme.colors.teal[700], padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Logo size={34} inverted />
          <View style={{ flex: 1 }}>
            <Txt style={{ color: '#fff', fontWeight: '700', fontSize: 17 }}>{p ? `${p.firstName} ${p.lastName}` : '…'}</Txt>
            {p?.lastNameAr && <Txt style={{ color: theme.colors.teal[100] }}>{p.firstNameAr} {p.lastNameAr}</Txt>}
          </View>
          <Badge tone="ok" label={t('mobile.identityActive')} />
        </View>
        <View style={{ alignItems: 'center', padding: 20, gap: 12 }}>
          {error ? <ErrorBox error={error} onRetry={refresh} /> : qr ? <QRCode value={qr.payload} size={230} ecl="M" color={theme.colors.ink[900]} backgroundColor="#fff" /> : <Loading />}
          <Txt v="mono" style={{ fontSize: 20, fontWeight: '700' }}>{p ? displayMedicalId(p.medicalId) : ''}</Txt>
          {qr && <Txt v="small">{left > 0 ? t('qr.expiresIn', { s: left }) : t('qr.expired')}</Txt>}
          <Txt v="small" style={{ textAlign: 'center' }}>{t('qr.hint')}</Txt>
          <Button variant="secondary" title={t('qr.refresh')} onPress={refresh} style={{ alignSelf: 'stretch' }} />
        </View>
      </View>

      <Card title={t('mobile.nfcCard')}>
        {shown ? (
          <>
            <Row style={{ justifyContent: 'space-between' }}><Txt v="mono">{shown.serial}</Txt><Badge tone={CARD_TONE[shown.status] ?? 'neutral'} label={t(`nfc.${shown.status}` as never)} /></Row>
            <Txt v="small">{shown.status === 'PENDING' ? t('nfcx.pendingBody') : d(shown.issuedAt)}</Txt>
          </>
        ) : <Txt v="muted">{t('nfcx.noActiveCard')}</Txt>}
        <Button variant="secondary" title={shown?.status === 'PENDING' ? t('nfcx.activate') : t('nfcx.title')} onPress={() => router.push('/(patient)/nfc')} />
      </Card>
    </Screen>
  );
}
