import { Redirect } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Loading, Logo } from '@/ui';
import { ONBOARDED_KEY } from '@/lib/onboarding';

export default function Index() {
  const { status, user } = useSession();
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  useEffect(() => {
    SecureStore.getItemAsync(ONBOARDED_KEY).then((v) => setOnboarded(v === '1')).catch(() => setOnboarded(true));
  }, []);
  if (status === 'loading' || (user?.role === 'PATIENT' && onboarded === null)) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.bg }}><Logo size={64} /><Loading /></View>;
  }
  if (!user) return <Redirect href="/login" />;
  if (user.role === 'PATIENT') return <Redirect href={onboarded ? '/(patient)/home' : '/onboarding'} />;
  return <Redirect href="/(pro)/home" />;
}
