import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { FlaskConical, Nfc, Settings, Smartphone } from 'lucide-react-native';
import { useI18n } from '../lib/i18n';
import { cancelNfc, NfcReadError, nfcStatus, openNfcSettings, readCredential, type NfcStatus } from '../lib/nfc';
import { theme } from '../theme';
import { Badge, Button, Field, Row, Txt } from '../ui';

const c = theme.colors;

/**
 * Phone NFC reading with every hardware state handled (missing module, no NFC, NFC off),
 * plus a clearly labelled simulation input for demonstrations without a physical card.
 * The component only reads the opaque token; the caller sends it to the server.
 */
export function NfcReader({ onCredential, busy, actionLabel, simulationLabel, simulation = true }: { onCredential(credential: string): Promise<void> | void; busy?: boolean; actionLabel: string; simulationLabel?: string; simulation?: boolean }) {
  const { t } = useI18n();
  const [status, setStatus] = useState<NfcStatus | null>(null);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState('');

  const check = useCallback(() => { nfcStatus().then(setStatus); }, []);
  useEffect(check, [check]);
  useFocusEffect(useCallback(() => () => { cancelNfc(); }, []));

  const read = async () => {
    setError(null);
    setReading(true);
    try {
      const credential = await readCredential(t('nfcx.scanning'));
      setReading(false);
      await onCredential(credential);
    } catch (e) {
      if (e instanceof NfcReadError) {
        if (e.reason === 'NO_CREDENTIAL') setError(t('nfcx.noCredential'));
        else if (e.reason === 'FAILED') { setError(t('nfcx.readError')); check(); }
      } else throw e;
    } finally {
      setReading(false);
    }
  };

  const panel = (icon: React.ReactNode, text: string, extra?: React.ReactNode) => (
    <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: c.ink[100], borderRadius: 8, padding: 12 }}>
      {icon}
      <View style={{ flex: 1, gap: 8 }}><Txt v="muted" style={{ color: c.ink[700] }}>{text}</Txt>{extra}</View>
    </View>
  );

  return (
    <View style={{ gap: 12 }}>
      {status === null ? <ActivityIndicator color={c.teal[600]} /> : status === 'READY' ? (
        <>
          <Button title={reading ? t('nfcx.scanning') : busy ? t('nfcx.verifying') : actionLabel} loading={reading || busy} onPress={read} icon={<Nfc size={18} color="#fff" />} />
          <Txt v="small">{t('nfcx.scanHint')}{Platform.OS === 'ios' ? ` ${t('nfcx.iosHint')}` : ''}</Txt>
        </>
      ) : status === 'DISABLED' ? panel(<Settings size={18} color={c.ink[700]} />, t('nfcx.disabled'), (
        <Row style={{ gap: 8 }}>
          <Button variant="secondary" title={t('nfcx.openSettings')} onPress={openNfcSettings} style={{ flex: 1 }} />
          <Button variant="ghost" title={t('nfcx.recheck')} onPress={check} />
        </Row>
      )) : status === 'UNSUPPORTED' ? panel(<Smartphone size={18} color={c.ink[700]} />, t('nfcx.unsupported'))
        : panel(<Smartphone size={18} color={c.ink[700]} />, t('nfcx.notInBuild'))}

      {error && <Txt v="small" style={{ color: c.critical[700] }}>{error}</Txt>}

      {simulation && (
        <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 12, gap: 8 }}>
          <Row style={{ gap: 6 }}><FlaskConical size={14} color={c.warning[700]} /><Badge tone="warn" label={t('nfcx.simulation')} /></Row>
          <Txt v="small">{t('nfcx.simulationHint')}</Txt>
          <Field label="s7n:1:…" value={manual} onChangeText={setManual} autoCapitalize="none" autoCorrect={false} />
          <Button variant="secondary" title={simulationLabel ?? t('nfcx.simulationActivate')} disabled={!manual.trim().startsWith('s7n:1:') || busy} loading={busy && !reading} onPress={() => onCredential(manual.trim())} />
        </View>
      )}
    </View>
  );
}
