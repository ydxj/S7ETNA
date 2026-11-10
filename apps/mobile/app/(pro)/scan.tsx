import type { IdentificationResult } from '@s7etna/shared-types';
import { ageFrom, displayMedicalId } from '@s7etna/shared-utilities';
import { isValidMedicalId, normalizeMedicalId } from '@s7etna/validation';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { AlertTriangle, ShieldCheck } from 'lucide-react-native';
import { NfcReader } from '@/components/NfcReader';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { nfcStatus } from '@/lib/nfc';
import { useOnline } from '@/lib/realtime';
import { useCan } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, ErrorBox, Field, Header, Row, Screen, Segmented, Txt } from '@/ui';

const c = theme.colors;
type Mode = 'NFC' | 'QR' | 'ID';

/**
 * Bedside identification for doctors and nurses. Every path (NFC card, QR, Medical ID) calls
 * the same central service as the desktop. The server resolves the patient and decides,
 * from this professional's role and care relationship, whether the record may be opened.
 */
export default function Scan() {
  const { t, d } = useI18n();
  const online = useOnline();
  const canEmergency = useCan('emergency.access');
  const [mode, setMode] = useState<Mode>('QR');
  const [medicalId, setMedicalId] = useState('');
  const [result, setResult] = useState<IdentificationResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [reason, setReason] = useState('');
  const [perm, requestPerm] = useCameraPermissions();
  const lastScan = useRef('');

  // Default to NFC on phones that can read cards.
  useEffect(() => { nfcStatus().then((s) => { if (s === 'READY') setMode('NFC'); }); }, []);

  const resolve = async (input: { credential?: string; medicalId?: string }) => {
    if (!online) { Alert.alert(t('common.offline')); return; }
    setBusy(true);
    setError(null);
    try {
      setResult(await api().post<IdentificationResult>('/patient-identity/resolve', input));
    } catch (e) {
      setResult(null);
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  const establish = async () => {
    if (!result) return;
    try {
      await api().post(`/patients/${result.patient.id}/care-relationship`, { reason, method: result.method });
      router.push({ pathname: '/(pro)/patient/[id]', params: { id: result.patient.id, method: result.method } });
    } catch (e) {
      Alert.alert(t('common.error'), errorMessage(e));
    }
  };

  const reset = () => { setResult(null); setError(null); lastScan.current = ''; };
  const notFound = error instanceof ApiRequestError && error.status === 404;
  return (
    <Screen>
      <Header title={t('identify.title')} />
      <Segmented value={mode} onChange={(m) => { setMode(m); reset(); }} items={[
        { value: 'NFC', label: t('identify.nfc') }, { value: 'QR', label: t('identify.qr') }, { value: 'ID', label: t('identify.medicalId') },
      ]} />

      {mode === 'NFC' && !result && (
        <Card title={t('nfcx.scanTitle')}>
          <NfcReader actionLabel={t('nfcx.scanReady')} simulationLabel={t('identify.simulate')} busy={busy} onCredential={(credential) => resolve({ credential })} />
        </Card>
      )}
      {mode === 'QR' && !result && (
        <Card>
          {!perm?.granted ? (
            <><Txt v="muted">{t('identify.scanQr')}</Txt><Button title={t('common.open')} onPress={requestPerm} /></>
          ) : (
            <View style={{ height: 320, borderRadius: 12, overflow: 'hidden', backgroundColor: '#000' }}>
              <CameraView style={{ flex: 1 }} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={busy ? undefined : ({ data }) => {
                if (/^s7[nq]:1:/.test(data) && data !== lastScan.current) {
                  lastScan.current = data;
                  resolve({ credential: data });
                }
              }} />
            </View>
          )}
          <Txt v="small">{t('identify.scanQr')}</Txt>
        </Card>
      )}
      {mode === 'ID' && !result && (
        <Card>
          <Field label={t('identify.enterId')} value={medicalId} onChangeText={(v) => setMedicalId(v.toUpperCase())} autoCapitalize="characters" placeholder="S7-MA-XXXXXXXX" />
          <Button title={t('common.search')} loading={busy} disabled={!isValidMedicalId(normalizeMedicalId(medicalId))} onPress={() => resolve({ medicalId: normalizeMedicalId(medicalId) })} />
        </Card>
      )}

      {notFound ? (
        <Card style={{ borderColor: c.critical[500] }}>
          <Row style={{ gap: 8 }}><AlertTriangle size={18} color={c.critical[700]} /><Txt v="h3" style={{ color: c.critical[700], flex: 1 }}>{t('identify.notFound')}</Txt></Row>
          <Button variant="ghost" title={t('common.retry')} onPress={reset} />
        </Card>
      ) : error ? <ErrorBox error={error} onRetry={reset} /> : null}

      {result && (
        <Card title={t('identify.identified')} right={<Badge tone="teal" label={result.method === 'NFC' ? t('identify.nfc') : result.method === 'QR' ? t('identify.qr') : t('identify.medicalId')} />}>
          <Row>
            <View style={{ width: 52, height: 52, borderRadius: 10, backgroundColor: c.teal[600], alignItems: 'center', justifyContent: 'center' }}><Txt style={{ color: '#fff', fontWeight: '700', fontSize: 18 }}>{result.patient.photoInitials}</Txt></View>
            <View style={{ flex: 1 }}>
              <Txt v="h2">{result.patient.firstName} {result.patient.lastName}</Txt>
              <Txt v="mono">{displayMedicalId(result.patient.medicalId)}</Txt>
              <Txt v="small">{d(result.patient.dateOfBirth)} · {t('patient.age', { n: ageFrom(result.patient.dateOfBirth) })}</Txt>
            </View>
          </Row>
          <Row style={{ gap: 6 }}>
            <ShieldCheck size={16} color={result.access.allowed ? c.success[700] : c.ink[500]} />
            <Txt v="small" style={{ flex: 1 }}>{t('patient.accessLevel')}</Txt>
            <Badge tone={result.access.level === 'CLINICAL' ? 'ok' : result.access.level === 'NONE' ? 'neutral' : 'blue'} label={t(`nfcx.access.${result.access.level}` as never)} />
          </Row>
          {result.access.allowed ? (
            <Button title={t('identify.openRecord')} onPress={() => router.push({ pathname: '/(pro)/patient/[id]', params: { id: result.patient.id, method: result.method } })} />
          ) : (
            <>
              <Txt v="muted">{t('identify.noAccess')}</Txt>
              {result.access.canEstablishCare && <>
                <Field label={t('identify.establishReason')} value={reason} onChangeText={setReason} />
                <Button title={t('identify.establishCare')} disabled={reason.trim().length < 3} onPress={establish} />
              </>}
              {canEmergency && <Button variant="danger" title={t('emergency.title')} onPress={() => router.push({ pathname: '/(pro)/patient/[id]', params: { id: result.patient.id, emergency: '1' } })} />}
            </>
          )}
          <Button variant="ghost" title={t('common.close')} onPress={reset} />
        </Card>
      )}
    </Screen>
  );
}
