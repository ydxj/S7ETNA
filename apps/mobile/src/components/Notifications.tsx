import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Bell, CalendarClock, FlaskConical, Pill, ShieldCheck, Stethoscope } from '../icons';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { theme } from '../theme';
import { Button, Card, Empty, ErrorBox, Header, Loading, Screen, Segmented, Txt } from '../ui';

const c = theme.colors;
interface Notif { id: string; kind: string; title: string; body: string; createdAt: string; readAt: string | null }
const KIND_ICON: Record<string, typeof Bell> = { APPOINTMENT_REMINDER: CalendarClock, APPOINTMENT_CHANGED: CalendarClock, MEDICATION_REMINDER: Pill, LAB_RESULT_AVAILABLE: FlaskConical, CARE_TEAM_UPDATE: Stethoscope, SECURITY: ShieldCheck };

/** Shared by patient and professional apps: list, mark one or all as read. */
export function NotificationsList() {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'unread' | 'all'>('all');
  const [busy, setBusy] = useState(false);
  const q = useQuery({ queryKey: ['notifications'], queryFn: () => api().get<{ items: Notif[]; unread: number }>('/notifications') });
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ['notifications'] }), qc.invalidateQueries({ queryKey: ['me', 'overview'] })]);
  const read = async (n: Notif) => {
    if (n.readAt) return;
    await api().post(`/notifications/${n.id}/read`).catch(() => undefined);
    refresh();
  };
  const readAll = async () => {
    setBusy(true);
    try { await api().post('/notifications/read-all'); await refresh(); } finally { setBusy(false); }
  };
  const items = (q.data?.items ?? []).filter((n) => filter === 'all' || !n.readAt);
  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Header title={t('notifications.title')} back={() => router.back()} />
      <Segmented value={filter} onChange={setFilter} items={[{ value: 'all', label: t('mx.all') }, { value: 'unread', label: `${t('mx.unread')} · ${q.data?.unread ?? 0}` }]} />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : !items.length ? <Empty title={t('mx.noNotifications')} /> : (
        <>
          {!!q.data?.unread && <Button variant="secondary" title={t('notifications.readAll')} loading={busy} onPress={readAll} />}
          <Card>
            {items.map((n, i) => {
              const Icon = KIND_ICON[n.kind] ?? Bell;
              return (
                <Pressable key={n.id} onPress={() => read(n)} accessibilityRole="button" style={{ flexDirection: 'row', gap: 12, paddingVertical: 10, borderBottomWidth: i === items.length - 1 ? 0 : 1, borderBottomColor: c.border }}>
                  <View style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: n.kind === 'SECURITY' ? c.warning[50] : c.teal[50], alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={18} strokeWidth={1.8} color={n.kind === 'SECURITY' ? c.warning[700] : c.teal[700]} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt v="h3" style={{ fontSize: 15, fontWeight: n.readAt ? '500' : '700' }}>{n.title}</Txt>
                    <Txt v="muted">{n.body}</Txt>
                    <Txt v="small">{dt(n.createdAt)}</Txt>
                  </View>
                  {!n.readAt && <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c.teal[500], marginTop: 6 }} accessibilityLabel={t('mx.unread')} />}
                </Pressable>
              );
            })}
          </Card>
        </>
      )}
    </Screen>
  );
}
