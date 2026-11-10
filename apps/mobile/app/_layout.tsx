import { QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { queryClient } from '@/lib/api';
import { I18nProvider, useI18n } from '@/lib/i18n';
import { SessionProvider, useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Button, Logo, Txt } from '@/ui';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <I18nProvider>
          <SessionProvider>
            <StatusBar style="dark" />
            <Shell />
          </SessionProvider>
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { locked } = useSession();
  const { dir } = useI18n();
  return (
    <View style={{ flex: 1, direction: dir, backgroundColor: theme.colors.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }} />
      {locked && <LockScreen />}
    </View>
  );
}

/** Shown over everything when a session resumes after more than 2 minutes in the background; no medical data is rendered underneath. */
function LockScreen() {
  const { t } = useI18n();
  const { unlock, logout } = useSession();
  return (
    <View style={{ position: 'absolute', inset: 0, backgroundColor: theme.colors.teal[700], alignItems: 'center', justifyContent: 'center', padding: 32, gap: 20 }}>
      <Logo size={72} inverted />
      <Txt v="h2" style={{ color: '#fff', textAlign: 'center' }}>{t('auth.reauth')}</Txt>
      <Button title={t('auth.biometric')} onPress={unlock} style={{ alignSelf: 'stretch' }} variant="secondary" />
      <Button title={t('common.logout')} onPress={logout} variant="ghost" style={{ alignSelf: 'stretch' }} />
    </View>
  );
}
