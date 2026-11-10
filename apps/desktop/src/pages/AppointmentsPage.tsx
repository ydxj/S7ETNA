import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, LogIn, XCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, EmptyState, ErrorState, Input, PageHeader, Spinner, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';
import type { Appointment } from '@/lib/types';

export function AppointmentsPage() {
  const { t, tm } = useI18n();
  const qc = useQueryClient();
  const canManage = useCan('appointment.manage');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const q = useQuery({ queryKey: ['appointments', date], queryFn: () => api().get<Appointment[]>('/appointments', { date }) });
  const act = async (a: Appointment, action: 'check-in' | 'cancel') => {
    try {
      await api().post(`/appointments/${a.id}/${action}`, action === 'cancel' ? { reason: 'Annulé à l\'accueil' } : undefined);
      qc.invalidateQueries({ queryKey: ['appointments'] });
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      <PageHeader title={t('appointments.title')} actions={<Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />} />
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState error={q.error} /> : !q.data?.length ? <EmptyState icon={<CalendarDays className="h-8 w-8" />} title={t('appointments.none')} /> : (
        <Card padded={false}>
          <ul className="divide-y divide-ink-100">
            {q.data.map((a) => (
              <li key={a.id} className="flex items-center gap-5 px-5 py-3">
                <span className="num w-14 text-lg font-semibold text-ink-700">{tm(a.startsAt)}</span>
                <div className="flex-1">
                  <Link to={`/patients/${a.patient.id}`} className="font-medium hover:text-teal-700">{a.patient.firstName} {a.patient.lastName}</Link>
                  <div className="text-xs text-ink-500">{a.reason} · {a.practitionerName} · {a.durationMin} min</div>
                </div>
                <Badge tone={a.status === 'CHECKED_IN' ? 'teal' : a.status === 'COMPLETED' ? 'ok' : a.status === 'CANCELLED' ? 'neutral' : 'blue'}>{t(`appointments.${a.status}` as never)}</Badge>
                {canManage && a.status === 'BOOKED' && <>
                  <Button size="sm" variant="secondary" icon={<LogIn className="h-4 w-4" />} onClick={() => act(a, 'check-in')}>{t('appointments.checkIn')}</Button>
                  <Button size="sm" variant="quiet" icon={<XCircle className="h-4 w-4" />} onClick={() => act(a, 'cancel')} />
                </>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
