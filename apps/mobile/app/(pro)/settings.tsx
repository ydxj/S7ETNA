import { LOCALES } from '@s7etna/i18n';
import { router } from 'expo-router';
import { Alert, Pressable } from 'react-native';
import { Bell, Lock, LogOut, ShieldCheck } from '@/icons';
import { apiUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Header, ListRow, Row, Screen, Txt } from '@/ui';

const c = theme.colors;

export default function Settings() {
  const { t, locale, setLocale } = useI18n();
  const { user, logout } = useSession();
  const confirmLogout = () => Alert.alert(t('common.logout'), t('mx.logoutConfirm'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('common.logout'), style: 'destructive', onPress: async () => { await logout(); router.replace('/login'); } },
  ]);
  return (
    <Screen>
      <Header title={user?.displayName ?? ''} subtitle={t('nav.profile')} />
      <Row><Badge tone="teal" label={t(`roles.${user?.role}` as never)} /><Txt v="small" style={{ flex: 1 }}>{user?.membership?.hospitalName} · {user?.membership?.hospitalCity}{user?.membership?.departmentName ? ` · ${user.membership.departmentName}` : ''}</Txt></Row>
      <Card title={t('common.language')}>
        <Row>{LOCALES.map((l) => (
          <Pressable key={l.code} onPress={() => setLocale(l.code)} accessibilityRole="radio" accessibilityState={{ selected: locale === l.code }} style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 8, borderWidth: 1, borderColor: locale === l.code ? c.teal[500] : c.ink[200], backgroundColor: locale === l.code ? c.teal[50] : c.surface }}>
            <Txt v="h3">{l.label}</Txt>
          </Pressable>
        ))}</Row>
      </Card>
      <Card title={t('mx.security')}>
        <ListRow icon={<Bell size={18} color={c.teal[700]} strokeWidth={1.8} />} title={t('notifications.title')} onPress={() => router.push('/(pro)/notifications')} />
        <ListRow icon={<Lock size={18} color={c.teal[700]} strokeWidth={1.8} />} title={t('mx.biometricLock')} subtitle={t('mobile.lockNotice')} />
        <ListRow last icon={<ShieldCheck size={18} color={c.teal[700]} strokeWidth={1.8} />} title={t('mx.proAccessRule')} subtitle={t('mx.proAccessRuleHint')} />
      </Card>
      <Txt v="small">API : {apiUrl}</Txt>
      <Button variant="danger" title={t('common.logout')} icon={<LogOut size={18} color="#fff" />} onPress={confirmLogout} />
    </Screen>
  );
}
