import { Redirect, Tabs } from 'expo-router';
import { ClipboardList, Home, ScanLine, User, Users } from '@/icons';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';

type IconCmp = typeof Home;
const icon = (I: IconCmp) => ({ color, size }: { color: string; size: number }) => <I color={color} size={size - 2} strokeWidth={1.8} />;

/** Professional experience. Doctors and nurses get different home screens and patient lists; the API enforces permissions. */
export default function ProTabs() {
  const { t } = useI18n();
  const { user, status } = useSession();
  if (status !== 'loading' && (!user || user.role === 'PATIENT')) return <Redirect href="/" />;
  const nurse = user?.role === 'NURSE';
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.colors.teal[700], tabBarInactiveTintColor: theme.colors.ink[400], tabBarStyle: { height: 64, paddingBottom: 8, paddingTop: 6 }, tabBarLabelStyle: { fontSize: 12, fontWeight: '600' } }}>
      <Tabs.Screen name="home" options={{ title: nurse ? t('mx.care') : t('nav.dashboard'), tabBarIcon: icon(nurse ? ClipboardList : Home) }} />
      <Tabs.Screen name="patients" options={{ title: nurse ? t('mx.myPatients') : t('mx.patients'), tabBarIcon: icon(Users) }} />
      <Tabs.Screen name="scan" options={{ title: t('mobile.scan'), tabBarIcon: icon(ScanLine) }} />
      <Tabs.Screen name="settings" options={{ title: t('nav.profile'), tabBarIcon: icon(User) }} />
      <Tabs.Screen name="patient/[id]" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
    </Tabs>
  );
}
