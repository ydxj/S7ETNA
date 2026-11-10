import { TIMELINE_CATEGORIES, type TimelineCategory } from '@s7etna/shared-types';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Activity, ClipboardList, FlaskConical, HeartPulse, Pill, Bed } from '../icons';
import { api } from '../lib/api';
import { useI18n } from '../lib/i18n';
import { theme } from '../theme';
import { Card, Empty, ErrorBox, Loading, Segmented, Txt } from '../ui';

interface Ev { id: string; type: string; summary: string; occurredAt: string; status: string; actor: { displayName: string } | null; hospital: { name: string } | null; organization: { name: string } }
type Filter = 'all' | TimelineCategory;

const ATTENTION = ['REFUSED', 'MISSED', 'HELD', 'ATTENTION', 'NOT_ADMINISTERED', 'DELAYED'];
const CAT_ICON: Record<TimelineCategory, typeof Activity> = { clinical: ClipboardList, medication: Pill, laboratory: FlaskConical, nursing: HeartPulse, stay: Bed };
function categoryOf(type: string): TimelineCategory | null {
  for (const [k, list] of Object.entries(TIMELINE_CATEGORIES)) if ((list as readonly string[]).includes(type)) return k as TimelineCategory;
  return null;
}

/** Patient timeline grouped by day, with category filter. Server-side filtering keeps payloads small. */
export function Timeline({ id }: { id: string }) {
  const { t, d, tm } = useI18n();
  const [filter, setFilter] = useState<Filter>('all');
  const q = useQuery({
    queryKey: ['patient', id, 'timeline', filter],
    queryFn: () => api().get<{ items: Ev[] }>(`/patients/${id}/timeline`, filter === 'all' ? { limit: 80 } : { category: filter, limit: 80 }),
  });
  const days = new Map<string, Ev[]>();
  for (const e of q.data?.items ?? []) {
    const k = d(e.occurredAt);
    days.set(k, [...(days.get(k) ?? []), e]);
  }
  return (
    <>
      <Segmented value={filter} onChange={setFilter} items={[{ value: 'all', label: t('mx.all') }, ...(Object.keys(TIMELINE_CATEGORIES) as TimelineCategory[]).map((c) => ({ value: c, label: t(`timeline.cat.${c}`) }))]} />
      {q.isLoading ? <Loading /> : q.isError ? <ErrorBox error={q.error} onRetry={() => q.refetch()} /> : !days.size ? <Empty title={t('mx.timelineEmpty')} /> : [...days.entries()].map(([day, evs]) => (
        <Card key={day} title={day}>
          {evs.map((e, i) => {
            const cat = categoryOf(e.type);
            const Icon = cat ? CAT_ICON[cat] : Activity;
            const warn = ATTENTION.includes(e.status);
            return (
              <View key={e.id} style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ alignItems: 'center', width: 28 }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: warn ? theme.colors.warning[50] : theme.colors.teal[50], alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={14} strokeWidth={1.9} color={warn ? theme.colors.warning[700] : theme.colors.teal[700]} />
                  </View>
                  {i < evs.length - 1 && <View style={{ flex: 1, width: 1, backgroundColor: theme.colors.ink[200], marginTop: 2 }} />}
                </View>
                <View style={{ flex: 1, paddingBottom: 12 }}>
                  <Txt v="h3" style={{ fontSize: 15 }}>{e.summary}</Txt>
                  <Txt v="small">{tm(e.occurredAt)}{e.actor ? ` · ${e.actor.displayName}` : ''} · {e.hospital?.name ?? e.organization.name}</Txt>
                </View>
              </View>
            );
          })}
        </Card>
      ))}
    </>
  );
}
