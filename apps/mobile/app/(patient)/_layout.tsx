import { Redirect, Tabs } from 'expo-router';
import { CalendarDays, FileText, Home, MessageCircle, QrCode } from '@/icons';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';

type IconCmp = typeof Home;
const icon = (I: IconCmp) => ({ color, size }: { color: string; size: number }) => <I color={color} size={size - 2} strokeWidth={1.8} />;

/** Patient experience: five primary destinations; profile, notifications and documents are secondary screens. */
export default function PatientTabs() {
  const { t } = useI18n();
  const { user, status } = useSession();
  if (status !== 'loading' && (!user || user.role !== 'PATIENT')) return <Redirect href="/" />;
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: theme.colors.teal[700], tabBarInactiveTintColor: theme.colors.ink[400], tabBarStyle: { height: 62, paddingBottom: 8, paddingTop: 6 }, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
      <Tabs.Screen name="home" options={{ title: t('nav.home'), tabBarIcon: icon(Home) }} />
      <Tabs.Screen name="record" options={{ title: t('nav.record'), tabBarIcon: icon(FileText) }} />
      <Tabs.Screen name="identity" options={{ title: t('nav.identity'), tabBarIcon: icon(QrCode) }} />
      <Tabs.Screen name="appointments" options={{ title: t('nav.appointments'), tabBarIcon: icon(CalendarDays) }} />
      <Tabs.Screen name="assistant" options={{ title: t('nav.assistant'), tabBarIcon: icon(MessageCircle) }} />
      <Tabs.Screen name="profile" options={{ href: null }} />
      <Tabs.Screen name="notifications" options={{ href: null }} />
      <Tabs.Screen name="nfc" options={{ href: null }} />
    </Tabs>
  );
}
