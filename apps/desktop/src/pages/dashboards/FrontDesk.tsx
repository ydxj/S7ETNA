import type { TranslationKey } from '@s7etna/i18n';
import { displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { LogIn, ScanLine, UserPlus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { DataTable, KpiStrip, Meter, SectionTitle, Skeleton } from '@/components/data';
import { Badge, Button, Card, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';
import type { Appointment } from '@/lib/types';
import { useOverview } from './AdminDashboard';

/** Reception: today's arrivals first, then bed availability and recent registrations. */
export function FrontDesk() {
  const { t, tm, d } = useI18n();
  const user = useSession((s) => s.user)!;
  const nav = useNavigate();
  const qc = useQueryClient();
  const appts = useQuery({ queryKey: ['appointments', 'today'], queryFn: () => api().get<Appointment[]>('/appointments'), refetchInterval: 30_000 });
  const recent = useQuery({ queryKey: ['patients', 'recent'], queryFn: () => api().get<{ id: string; medicalId: string; firstName: string; lastName: string; registeredAt: string }[]>('/patients/recent') });
  const ov = useOverview();
  const checkIn = async (a: Appointment) => {
    try {
      await api().post(`/appointments/${a.id}/check-in`);
      toast.ok(`${t('appointments.CHECKED_IN')} — ${a.patient.firstName} ${a.patient.lastName}`);
      qc.invalidateQueries({ queryKey: ['appointments'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const list = appts.data ?? [];
  const waiting = list.filter((a) => a.status === 'CHECKED_IN').length;
  const expected = list.filter((a) => a.status === 'BOOKED').length;

  return (
    <>
      <div className="flex items-end justify-between mb-5">
        <div><p className="text-[13px] text-ink-500">{d(new Date())} · {user.membership?.hospitalName}</p><h1 className="text-[22px] font-semibold mt-0.5">{t('reception.title')}</h1></div>
        <div className="flex gap-2">
          <Button variant="secondary" icon={<ScanLine className="h-4 w-4" />} onClick={() => nav('/identify')}>{t('nav.identify')}</Button>
          <Button icon={<UserPlus className="h-4 w-4" />} onClick={() => nav('/register')}>{t('nav.register')}</Button>
        </div>
      </div>
      <KpiStrip items={[
        { label: t('reception.expected'), value: expected },
        { label: t('reception.waiting'), value: waiting, tone: waiting ? 'teal' : 'default' },
        { label: t('appointments.COMPLETED'), value: list.filter((a) => a.status === 'COMPLETED').length },
        { label: t('appointments.NO_SHOW'), value: list.filter((a) => a.status === 'NO_SHOW').length, tone: 'warn' },
        { label: t('dashboard.availableBeds'), value: ov.data ? ov.data.totals.beds - ov.data.totals.occupied : '…' },
      ]} />
      <div className="grid grid-cols-[1.5fr_1fr] gap-5 mt-5 items-start">
        <Card padded={false}>
          <div className="px-5 pt-4"><SectionTitle action={<Link to="/appointments" className="text-[12.5px] text-teal-700 hover:underline">{t('common.seeAll')}</Link>}>{t('dashboard.todayAppointments')}</SectionTitle></div>
          <DataTable dense loading={appts.isLoading} rows={list} rowKey={(r) => r.id} onRowClick={(r) => nav(`/patients/${r.patient.id}`)} columns={[
            { key: 't', header: t('common.time'), width: '64px', cell: (r) => <span className="num font-semibold">{tm(r.startsAt)}</span> },
            { key: 'p', header: t('nav.patients'), cell: (r) => <div><div className="font-medium">{r.patient.firstName} {r.patient.lastName}</div><div className="text-[12px] text-ink-500 num">{displayMedicalId(r.patient.medicalId)}</div></div> },
            { key: 'dr', header: t('appointments.practitioner'), cell: (r) => <span className="text-ink-700">{r.practitionerName}</span> },
            { key: 's', header: t('common.status'), cell: (r) => <Badge tone={r.status === 'CHECKED_IN' ? 'teal' : r.status === 'COMPLETED' ? 'ok' : r.status === 'NO_SHOW' ? 'warn' : r.status === 'CANCELLED' ? 'neutral' : 'blue'}>{t(`appointments.${r.status}` as TranslationKey)}</Badge> },
            { key: 'a', header: '', align: 'end', cell: (r) => r.status === 'BOOKED' ? <Button size="sm" variant="secondary" icon={<LogIn className="h-3.5 w-3.5" />} onClick={(e) => { e.stopPropagation(); checkIn(r); }}>{t('appointments.checkIn')}</Button> : null },
          ]} />
        </Card>
        <div className="space-y-5">
          <Card title={t('reception.beds')}>
            {!ov.data ? <Skeleton className="h-32" /> : (
              <ul className="space-y-3">
                {ov.data.departments.filter((x) => x.beds).map((x) => (
                  <li key={x.id} className="flex items-center gap-3">
                    <span className="w-36 text-[13px] truncate">{x.name}</span>
                    <div className="flex-1"><Meter value={x.occupied} max={x.beds} /></div>
                    <span className="num text-[12.5px] w-20 text-end"><b className="text-ok-700">{x.beds - x.occupied - x.cleaning}</b> <span className="text-ink-400">/ {x.beds}</span></span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t('dashboard.recentPatients')} padded={false}>
            <ul className="divide-y divide-ink-100">
              {recent.data?.map((p) => (
                <li key={p.id}><Link to={`/patients/${p.id}`} className="flex justify-between px-5 py-2.5 hover:bg-canvas"><span><span className="block text-[13px] font-medium">{p.firstName} {p.lastName}</span><span className="block text-[12px] text-ink-500 num">{displayMedicalId(p.medicalId)}</span></span><span className="text-[12px] text-ink-500 num">{d(p.registeredAt)}</span></Link></li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </>
  );
}
