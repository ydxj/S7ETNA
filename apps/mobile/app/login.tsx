import { LOCALES } from '@s7etna/i18n';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api, ApiRequestError, apiUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Button, Card, ErrorBox, Field, Logo, Row, Txt } from '@/ui';

const MOBILE_ROLES = ['PATIENT', 'DOCTOR', 'NURSE'];

export default function Login() {
  const { t, locale, setLocale, dir } = useI18n();
  const { setUser } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<unknown>(null);
  const demo = useQuery({ queryKey: ['demo'], queryFn: () => api().get<{ enabled: boolean; accounts: { username: string; displayName: string; role: string }[] }>('/auth/demo-accounts'), retry: 1 });

  const finish = (u: Parameters<typeof setUser>[0]) => {
    setUser(u);
    router.replace('/');
  };
  const submit = async () => {
    setBusy('form');
    setError(null);
    try {
      finish((await api().login(email.trim(), password, `${Platform.OS} phone`)).user);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  const demoLogin = async (u: string) => {
    setBusy(u);
    setError(null);
    try {
      finish((await api().demoLogin(u)).user);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  };
  const invalid = error instanceof ApiRequestError && error.code === 'INVALID_CREDENTIALS';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.colors.bg, direction: dir }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }} keyboardShouldPersistTaps="handled">
          <Row style={{ justifyContent: 'space-between' }}>
            <Row><Logo size={40} /><View><Txt v="h2" style={{ letterSpacing: 2 }}>S7ETNA</Txt><Txt v="small" style={{ color: theme.colors.teal[700] }}>صحتنا</Txt></View></Row>
            <Row style={{ gap: 4 }}>
              {LOCALES.map((l) => (
                <Pressable key={l.code} onPress={() => setLocale(l.code)} style={{ paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6, backgroundColor: locale === l.code ? theme.colors.teal[50] : 'transparent' }}>
                  <Txt v="small" style={{ fontWeight: '700', color: locale === l.code ? theme.colors.teal[700] : theme.colors.muted }}>{l.code.toUpperCase()}</Txt>
                </Pressable>
              ))}
            </Row>
          </Row>
          <Txt v="muted">{t('brand.slogan')}</Txt>
          <Card>
            <Txt v="h2">{t('auth.patientTitle')}</Txt>
            <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" textContentType="username" />
            <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry textContentType="password" />
            {invalid ? <Txt style={{ color: theme.colors.critical[700] }}>{t('auth.invalid')}</Txt> : error ? <ErrorBox error={error} /> : null}
            <Button title={t('auth.signIn')} onPress={submit} loading={busy === 'form'} disabled={!email || !password} />
            <Button variant="ghost" title={t('mobile.activateAccount')} onPress={() => router.push('/activate')} />
          </Card>
          {demo.data?.enabled && (
            <Card title={t('auth.demoAccounts')}>
              {demo.data.accounts.filter((a) => MOBILE_ROLES.includes(a.role)).map((a) => (
                <Pressable key={a.username} onPress={() => demoLogin(a.username)} disabled={!!busy} style={({ pressed }) => ({ minHeight: theme.touch, justifyContent: 'center', borderWidth: 1, borderColor: theme.colors.ink[200], borderRadius: 8, paddingHorizontal: 14, opacity: pressed || busy === a.username ? 0.6 : 1 })}>
                  <Txt v="h3">{t(`roles.${a.role}` as never)}</Txt>
                  <Txt v="small">{a.displayName}</Txt>
                </Pressable>
              ))}
            </Card>
          )}
          {demo.isError && <Txt v="small">API: {apiUrl}</Txt>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
