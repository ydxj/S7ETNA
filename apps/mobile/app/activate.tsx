import { isStrongPassword, isValidMedicalId, normalizeMedicalId, PASSWORD_POLICY } from '@s7etna/validation';
import { router } from 'expo-router';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Card, ErrorBox, Field, Screen, Txt } from '@/ui';

/** First-time patient onboarding with the Medical ID + one-time code handed over at reception. */
export default function Activate() {
  const { t } = useI18n();
  const [f, setF] = useState({ medicalId: '', code: '', email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [done, setDone] = useState(false);
  const idOk = isValidMedicalId(normalizeMedicalId(f.medicalId));
  const pwOk = isStrongPassword(f.password);
  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api().post('/patients/activate', { medicalId: normalizeMedicalId(f.medicalId), activationCode: f.code.trim().toUpperCase(), email: f.email.trim(), password: f.password });
      setDone(true);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Screen>
      <Txt v="h1">{t('mobile.yourMedicalId')}</Txt>
      {done ? (
        <Card><Txt v="h3">{t('common.success')}</Txt><Button title={t('auth.signIn')} onPress={() => router.replace('/login')} /></Card>
      ) : (
        <Card>
          <Field label={t('patient.medicalId')} value={f.medicalId} onChangeText={(v) => setF({ ...f, medicalId: v.toUpperCase() })} autoCapitalize="characters" placeholder="S7-MA-XXXXXXXX" error={f.medicalId.length > 13 && !idOk ? t('identify.invalidMedicalId') : undefined} />
          <Field label={t('mobile.activationCode')} value={f.code} onChangeText={(v) => setF({ ...f, code: v.toUpperCase() })} autoCapitalize="characters" />
          <Field label={t('auth.email')} value={f.email} onChangeText={(v) => setF({ ...f, email: v })} autoCapitalize="none" keyboardType="email-address" />
          <Field label={t('auth.password')} value={f.password} onChangeText={(v) => setF({ ...f, password: v })} secureTextEntry hint={PASSWORD_POLICY.description} error={f.password && !pwOk ? PASSWORD_POLICY.description : undefined} />
          {error ? <ErrorBox error={error} /> : null}
          <Button title={t('common.submit')} loading={busy} disabled={!idOk || f.code.length < 6 || !f.email.includes('@') || !pwOk} onPress={submit} />
        </Card>
      )}
      <Button variant="ghost" title={t('common.back')} onPress={() => router.back()} />
    </Screen>
  );
}
