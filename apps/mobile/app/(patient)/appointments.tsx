import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Button, Card, Empty, Field, Loading, Row, Screen, Txt } from '@/ui';

interface Appt { id: string; startsAt: string; reason: string; status: string; practitionerName?: string; hospital?: { name: string; city: string } }

export default function Appointments() {
  const { t, dt } = useI18n();
  const q = useQuery({ queryKey: ['me', 'appointments'], queryFn: () => api().get<Appt[]>('/me/appointments') });
  const [booking, setBooking] = useState(false);
  const now = Date.now();
  const upcoming = (q.data ?? []).filter((a) => new Date(a.startsAt).getTime() >= now && a.status !== 'CANCELLED').reverse();
  const past = (q.data ?? []).filter((a) => !upcoming.includes(a));

  const cancel = (a: Appt) => Alert.alert(t('appointments.cancel'), dt(a.startsAt), [
    { text: t('common.no'), style: 'cancel' },
    { text: t('common.yes'), style: 'destructive', onPress: async () => { await api().post(`/appointments/${a.id}/cancel`, { reason: 'Annulé par le patient' }); q.refetch(); } },
  ]);

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => q.refetch()}>
      <Row style={{ justifyContent: 'space-between' }}><Txt v="h1">{t('appointments.title')}</Txt><Button title={t('appointments.book')} onPress={() => setBooking(!booking)} variant={booking ? 'secondary' : 'primary'} /></Row>
      {booking && <Book onDone={() => { setBooking(false); q.refetch(); }} />}
      {q.isLoading ? <Loading /> : (
        <>
          <Card title={t('appointments.next')}>
            {upcoming.length ? upcoming.map((a) => (
              <View key={a.id} style={{ gap: 4, borderBottomWidth: 1, borderBottomColor: theme.colors.border, paddingBottom: 10 }}>
                <Txt v="h3">{dt(a.startsAt)}</Txt>
                <Txt v="muted">{a.reason} · {a.practitionerName}</Txt>
                <Row style={{ justifyContent: 'space-between' }}><Txt v="small">{a.hospital?.name}, {a.hospital?.city}</Txt>{a.status === 'BOOKED' && <Pressable onPress={() => cancel(a)}><Txt v="small" style={{ color: theme.colors.critical[700], fontWeight: '600' }}>{t('appointments.cancel')}</Txt></Pressable>}</Row>
              </View>
            )) : <Empty title={t('appointments.none')} />}
          </Card>
          {past.length > 0 && <Card title={t('clinical.history')}>{past.map((a) => <Row key={a.id} style={{ justifyContent: 'space-between' }}><Txt v="small">{dt(a.startsAt)} · {a.practitionerName}</Txt><Badge label={t(`appointments.${a.status}` as never)} /></Row>)}</Card>}
        </>
      )}
    </Screen>
  );
}

function Book({ onDone }: { onDone(): void }) {
  const { t, tm } = useI18n();
  const patientId = useSession().user!.patientId!;
  const facilities = useQuery({ queryKey: ['me', 'facilities'], queryFn: () => api().get<{ id: string; name: string; city: string }[]>('/me/facilities') });
  const [hospital, setHospital] = useState<string | null>(null);
  const docs = useQuery({ queryKey: ['practitioners', hospital], enabled: !!hospital, queryFn: () => api().get<{ id: string; displayName: string; specialty: string | null }[]>('/practitioners', { hospitalId: hospital }) });
  const [doc, setDoc] = useState<string | null>(null);
  const [date, setDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const slots = useQuery({ queryKey: ['slots', doc, date], enabled: !!doc, queryFn: () => api().get<string[]>('/appointments/slots', { practitionerId: doc, date, hospitalId: hospital }) });
  const [slot, setSlot] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const chip = (active: boolean) => ({ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, borderWidth: 1, borderColor: active ? theme.colors.teal[500] : theme.colors.ink[200], backgroundColor: active ? theme.colors.teal[50] : theme.colors.surface });
  return (
    <Card title={t('appointments.book')}>
      <Row style={{ flexWrap: 'wrap' }}>{facilities.data?.map((h) => <Pressable key={h.id} onPress={() => { setHospital(h.id); setDoc(null); }} style={chip(hospital === h.id)}><Txt>{h.name}</Txt></Pressable>)}</Row>
      {hospital && <Row style={{ flexWrap: 'wrap' }}>{docs.data?.map((d) => <Pressable key={d.id} onPress={() => setDoc(d.id)} style={chip(doc === d.id)}><Txt>{d.displayName}</Txt>{d.specialty && <Txt v="small">{d.specialty}</Txt>}</Pressable>)}</Row>}
      {doc && <Field label={t('common.date')} value={date} onChangeText={setDate} placeholder="AAAA-MM-JJ" />}
      {doc && <Row style={{ flexWrap: 'wrap' }}>{slots.data?.length ? slots.data.map((s) => <Pressable key={s} onPress={() => setSlot(s)} style={chip(slot === s)}><Txt v="mono">{tm(s)}</Txt></Pressable>) : <Txt v="muted">{t('appointments.none')}</Txt>}</Row>}
      {slot && <Field label={t('common.reason')} value={reason} onChangeText={setReason} />}
      <Button title={t('common.confirm')} loading={busy} disabled={!slot || reason.trim().length < 2} onPress={async () => {
        setBusy(true);
        try { await api().post('/appointments', { patientId, practitionerId: doc, hospitalId: hospital, startsAt: slot, reason }); onDone(); } catch (e) { Alert.alert(t('common.error'), String((e as Error).message)); } finally { setBusy(false); }
      }} />
    </Card>
  );
}
