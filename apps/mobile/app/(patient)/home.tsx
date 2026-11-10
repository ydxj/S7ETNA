import type { MedicationDose, PatientIdentity, TimelineEvent } from '@s7etna/shared-types';
import { displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { AlertTriangle, Bell, CalendarClock, ChevronRight, FileText, FlaskConical, History, MessageCircle, Pill, UserRound } from '@/icons';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import { theme } from '@/theme';
import { Badge, Card, Empty, ErrorBox, IconButton, ListRow, Loading, Row, Screen, Tile, Txt } from '@/ui';

const c = theme.colors;

interface Overview {
  patient: PatientIdentity;
  nextAppointment: { startsAt: string; reason: string; practitionerName?: string; hospital?: { name: string; city: string } } | null;
  reminders: MedicationDose[];
  card: { status: string; serial: string | null };
  unreadNotifications: number;
  recentActivity: TimelineEvent[];
}
interface HealthSummary {
  bloodType?: { value: string } | null;
  clinical: { allergies: { id: string; substance: string; severity: string; verification: string }[]; conditions: { id: string; name: string }[]; activeMedications: { id: string; name: string; strength: string }[] } | null;
}

export default function Home() {
  const { t, dt, tm } = useI18n();
  const id = useSession().user!.patientId!;
  const q = useQuery({ queryKey: ['me', 'overview'], queryFn: () => api().get<Overview>('/me/overview') });
  const h = useQuery({ queryKey: ['patient', id, 'summary'], queryFn: () => api().get<HealthSummary>(`/patients/${id}/summary`) });
  if (q.isLoading) return <Screen><Loading /></Screen>;
  if (q.isError) return <Screen><ErrorBox error={q.error} onRetry={() => q.refetch()} /></Screen>;
  const o = q.data!;
  const cl = h.data?.clinical;
  const open = (tab: string) => router.push({ pathname: '/(patient)/record', params: { tab } });

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => { q.refetch(); h.refetch(); }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View style={{ flex: 1 }}><Txt v="muted">{t('mobile.welcome', { name: o.patient.firstName })}</Txt><Txt v="h1">{t('mx.mySpace')}</Txt></View>
        <Row style={{ gap: 8 }}>
          <IconButton label={t('notifications.title')} count={o.unreadNotifications} icon={<Bell size={20} color={c.ink[700]} strokeWidth={1.8} />} onPress={() => router.push('/(patient)/notifications')} />
          <IconButton label={t('nav.profile')} icon={<UserRound size={20} color={c.ink[700]} strokeWidth={1.8} />} onPress={() => router.push('/(patient)/profile')} />
        </Row>
      </Row>

      <Pressable onPress={() => router.push('/(patient)/identity')} accessibilityRole="button" style={{ backgroundColor: c.teal[700], borderRadius: 12, padding: 18, gap: 6 }}>
        <Txt v="label" style={{ color: c.teal[100] }}>{t('mobile.yourMedicalId')}</Txt>
        <Txt style={{ color: '#fff', fontSize: 26, fontWeight: '700', letterSpacing: 1.5, fontVariant: ['tabular-nums'] }}>{displayMedicalId(o.patient.medicalId)}</Txt>
        <Row style={{ justifyContent: 'space-between' }}>
          <Row style={{ gap: 4 }}><Txt style={{ color: c.teal[100] }}>{t('mobile.showQr')}</Txt><ChevronRight size={16} color={c.teal[100]} /></Row>
          <Badge tone={o.card.status === 'ACTIVE' ? 'ok' : 'neutral'} label={`${t('mobile.nfcCard')} · ${t(`nfc.${o.card.status}` as never)}`} />
        </Row>
      </Pressable>

      <Card title={t('mx.healthSummary')} right={<Pressable onPress={() => open('summary')} hitSlop={8}><Txt v="small" style={{ color: c.teal[700], fontWeight: '600' }}>{t('mx.seeAll')}</Txt></Pressable>}>
        {h.isLoading ? <Loading /> : !cl ? <Txt v="muted">{t('common.empty')}</Txt> : (
          <View style={{ gap: 10 }}>
            <View style={{ gap: 6 }}>
              <Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('patient.allergies')}</Txt>
              {cl.allergies.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                  {cl.allergies.map((a) => (
                    <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: c.critical[50], borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4 }}>
                      <AlertTriangle size={13} color={c.critical[700]} /><Txt v="small" style={{ color: c.critical[700], fontWeight: '600' }}>{a.substance}</Txt>
                    </View>
                  ))}
                </View>
              ) : <Txt v="small">{t('patient.noAllergies')}</Txt>}
            </View>
            <Row style={{ alignItems: 'flex-start' }}>
              <View style={{ flex: 1, gap: 2 }}><Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('patient.conditions')}</Txt><Txt>{cl.conditions.map((x) => x.name).join(', ') || '—'}</Txt></View>
              {h.data?.bloodType && <View style={{ alignItems: 'flex-end' }}><Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('patient.bloodType')}</Txt><Txt v="h3">{h.data.bloodType.value}</Txt></View>}
            </Row>
            <View style={{ gap: 2 }}><Txt v="small" style={{ fontWeight: '600', color: c.ink[700] }}>{t('mx.activeTreatment')}</Txt><Txt>{[...new Set(cl.activeMedications.map((m) => `${m.name} ${m.strength}`))].join(' · ') || '—'}</Txt></View>
          </View>
        )}
      </Card>

      <Card title={t('appointments.next')}>
        {o.nextAppointment ? (
          <Row style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: c.teal[50], alignItems: 'center', justifyContent: 'center' }}><CalendarClock size={20} color={c.teal[700]} strokeWidth={1.8} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt v="h3">{dt(o.nextAppointment.startsAt)}</Txt>
              <Txt v="muted">{o.nextAppointment.reason}{o.nextAppointment.practitionerName ? ` · ${o.nextAppointment.practitionerName}` : ''}</Txt>
              {o.nextAppointment.hospital && <Txt v="small">{o.nextAppointment.hospital.name}, {o.nextAppointment.hospital.city}</Txt>}
            </View>
          </Row>
        ) : <Txt v="muted">{t('appointments.none')}</Txt>}
      </Card>

      <Card title={t('mobile.reminders')}>
        {o.reminders.length ? o.reminders.map((d) => (
          <Row key={d.id} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 56, paddingVertical: 6, borderRadius: 8, backgroundColor: c.teal[50], alignItems: 'center' }}><Txt style={{ fontWeight: '700', color: c.teal[700], fontVariant: ['tabular-nums'] }}>{tm(d.scheduledAt)}</Txt></View>
            <View style={{ flex: 1 }}>
              <Txt v="h3">{d.medicationName}</Txt>
              <Txt v="small">{d.doseAmount} {d.doseUnit} · {t(`mx.route.${d.route}` as never)}</Txt>
              {d.instructions && <Txt v="small" style={{ color: c.ink[700] }}>{d.instructions}</Txt>}
            </View>
          </Row>
        )) : <Empty title={t('mx.noReminders')} hint={t('mx.noRemindersHint')} />}
      </Card>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tile icon={<FileText size={20} color={c.teal[700]} strokeWidth={1.8} />} label={t('mx.documents')} onPress={() => open('documents')} />
        <Tile icon={<FlaskConical size={20} color={c.teal[700]} strokeWidth={1.8} />} label={t('patient.labs')} onPress={() => open('labs')} />
        <Tile icon={<Pill size={20} color={c.teal[700]} strokeWidth={1.8} />} label={t('mx.prescriptions')} onPress={() => open('medications')} />
        <Tile icon={<MessageCircle size={20} color={c.teal[700]} strokeWidth={1.8} />} label={t('ai.title')} onPress={() => router.push('/(patient)/assistant')} />
      </View>

      <Card title={t('mobile.recentActivity')} right={<Pressable onPress={() => open('timeline')} hitSlop={8}><Txt v="small" style={{ color: c.teal[700], fontWeight: '600' }}>{t('mx.seeAll')}</Txt></Pressable>}>
        {o.recentActivity.length ? o.recentActivity.slice(0, 5).map((e, i, all) => (
          <ListRow key={e.id} last={i === all.length - 1} icon={<History size={18} color={c.teal[700]} strokeWidth={1.8} />} title={e.summary} subtitle={`${dt(e.occurredAt)} · ${e.hospital?.name ?? e.organization.name}`} />
        )) : <Empty title={t('common.empty')} />}
      </Card>
    </Screen>
  );
}
