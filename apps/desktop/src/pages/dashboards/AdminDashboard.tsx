import { colors } from '@s7etna/design-system';
import type { TranslationKey } from '@s7etna/i18n';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, BedDouble, CalendarDays, FlaskConical, Stethoscope, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AreaChart, GroupedBars, StackedBar } from '@/components/charts';
import { DataTable, KpiStrip, Meter, SectionTitle, Skeleton, StatusDot } from '@/components/data';
import { Badge, Card, ErrorState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/lib/session';

export interface Overview {
  totals: { patients: number; professionals: number; consultations30d: number; appointmentsToday: number; admitted: number; discharged30d: number; beds: number; occupied: number; labTurnaroundHours: number | null };
  professionalsByRole: Record<string, number>;
  appointmentsTodayByStatus: Record<string, number>;
  consultationsPerDay: { day: string; count: number }[];
  admissionsPerWeek: { week: string; admitted: number; discharged: number }[];
  departments: { id: string; name: string; code: string; consultations30d: number; inpatients: number; beds: number; occupied: number; cleaning: number }[];
  medicationAdministration7d: { administered: number; delayed: number; refused: number; missed: number; held: number; notAdministered: number };
  alerts: { level: 'HIGH' | 'MODERATE' | 'LOW'; code: string; count: number }[];
  recentActivity: { id: string; at: string; action: string; actor: string; role: string | null }[];
}

export function useOverview() {
  return useQuery({ queryKey: ['analytics', 'overview'], queryFn: () => api().get<Overview>('/analytics/overview'), refetchInterval: 60_000 });
}

const ALERT_LINK: Record<string, string> = { OVERDUE_DOSES: '/medication', STALE_LAB_ORDERS: '/laboratory', EMERGENCY_REVIEW: '/audit', BEDS_OUT_OF_SERVICE: '/admissions' };

export function AdminDashboard() {
  const { t, d, dt, locale } = useI18n();
  const user = useSession((s) => s.user)!;
  const q = useOverview();
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const o = q.data;
  const dayLabel = (s: string) => new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA-u-nu-latn' : locale === 'en' ? 'en-GB' : 'fr-MA', { day: '2-digit', month: 'short' }).format(new Date(`${s}T12:00:00Z`));

  return (
    <>
      <PageHeader title={t('admin.dashboardTitle')} subtitle={`${user.membership?.hospitalName} · ${d(new Date())}`} />
      {!o ? <Skeleton className="h-[88px]" /> : (
        <KpiStrip items={[
          { label: t('admin.kpi.patients'), value: o.totals.patients, icon: <Users className="h-3.5 w-3.5" />, hint: t('admin.kpi.patientsHint') },
          { label: t('admin.kpi.professionals'), value: o.totals.professionals, hint: `${o.professionalsByRole.DOCTOR ?? 0} ${t('admin.charts.doctors')} · ${o.professionalsByRole.NURSE ?? 0} ${t('admin.charts.nurses')}` },
          { label: t('admin.kpi.consultations'), value: o.totals.consultations30d, icon: <Stethoscope className="h-3.5 w-3.5" />, hint: t('admin.kpi.last30') },
          { label: t('dashboard.todayAppointments'), value: o.totals.appointmentsToday, icon: <CalendarDays className="h-3.5 w-3.5" />, hint: `${o.appointmentsTodayByStatus.CHECKED_IN ?? 0} ${t('appointments.CHECKED_IN').toLowerCase()} · ${o.appointmentsTodayByStatus.NO_SHOW ?? 0} ${t('appointments.NO_SHOW').toLowerCase()}` },
          { label: t('dashboard.currentAdmissions'), value: o.totals.admitted, tone: 'teal', icon: <BedDouble className="h-3.5 w-3.5" />, hint: `${o.totals.discharged30d} ${t('admin.kpi.discharged30')}` },
          { label: t('admin.kpi.occupancy'), value: `${o.totals.beds ? Math.round((o.totals.occupied / o.totals.beds) * 100) : 0}%`, hint: `${o.totals.occupied} / ${o.totals.beds} ${t('nav.beds').toLowerCase()}` },
        ]} />
      )}

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 mt-5">
        <Card padded={false}>
          <div className="px-5 pt-4"><SectionTitle sub={t('admin.kpi.last30')}>{t('admin.charts.consultations')}</SectionTitle></div>
          <div className="px-3 pb-3">{o ? <AreaChart data={o.consultationsPerDay.map((x) => ({ label: dayLabel(x.day), value: x.count }))} ariaLabel={t('admin.charts.consultations')} /> : <Skeleton className="h-44 m-2" />}</div>
        </Card>
        <Card padded={false}>
          <div className="px-5 pt-4"><SectionTitle sub={t('admin.charts.weeks')}>{t('admin.charts.admissions')}</SectionTitle></div>
          <div className="px-3 pb-2">{o ? <GroupedBars data={o.admissionsPerWeek.map((w) => ({ label: dayLabel(w.week), values: [w.admitted, w.discharged] }))} series={[{ name: t('admin.charts.admitted'), color: colors.teal[500] }, { name: t('admin.charts.discharged'), color: colors.blue[300] }]} ariaLabel={t('admin.charts.admissions')} /> : <Skeleton className="h-44 m-2" />}</div>
          <div className="flex gap-4 px-5 pb-4 text-[12px] text-ink-500"><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-teal-500" />{t('admin.charts.admitted')}</span><span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-blue-300" />{t('admin.charts.discharged')}</span></div>
        </Card>
      </div>

      <div className="grid grid-cols-[1.6fr_1fr] gap-5 mt-5">
        <Card padded={false}>
          <div className="px-5 pt-4"><SectionTitle action={<Link to="/services" className="text-[12.5px] text-teal-700 hover:underline">{t('common.seeAll')}</Link>}>{t('admin.charts.departments')}</SectionTitle></div>
          <DataTable dense rows={o?.departments.filter((x) => x.beds || x.consultations30d) ?? []} loading={!o} rowKey={(r) => r.id} columns={[
            { key: 'name', header: t('admissions.department'), cell: (r) => <span className="font-medium">{r.name}</span> },
            { key: 'c', header: t('admin.kpi.consultations'), align: 'end', cell: (r) => <span className="num">{r.consultations30d}</span> },
            { key: 'i', header: t('dashboard.inpatients'), align: 'end', cell: (r) => <span className="num">{r.inpatients}</span> },
            { key: 'o', header: t('admin.kpi.occupancy'), width: '200px', cell: (r) => r.beds ? <div className="flex items-center gap-3"><div className="flex-1"><Meter value={r.occupied} max={r.beds} /></div><span className="num text-[12px] text-ink-500 w-12 text-end">{r.occupied}/{r.beds}</span></div> : <span className="text-ink-300">—</span> },
          ]} />
        </Card>
        <div className="space-y-5">
          <Card title={t('admin.alerts')}>
            {!o ? <Skeleton className="h-20" /> : !o.alerts.length ? <p className="text-sm text-ink-500">{t('admin.noAlerts')}</p> : (
              <ul className="space-y-2">
                {o.alerts.map((a) => (
                  <li key={a.code}>
                    <Link to={ALERT_LINK[a.code] ?? '/'} className="flex items-center gap-3 rounded-md border border-ink-100 px-3 py-2 hover:border-ink-200 hover:bg-canvas">
                      <AlertTriangle className={a.level === 'HIGH' ? 'h-4 w-4 text-crit-500' : a.level === 'MODERATE' ? 'h-4 w-4 text-warn-500' : 'h-4 w-4 text-ink-400'} />
                      <span className="flex-1 text-[13px]">{t(`admin.alert.${a.code}` as TranslationKey)}</span>
                      <span className="num font-semibold">{a.count}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title={t('admin.charts.medadmin')}>
            {o ? <StackedBar ariaLabel={t('admin.charts.medadmin')} parts={[
              { label: t('medadmin.ADMINISTERED'), value: o.medicationAdministration7d.administered, color: colors.success[500] },
              { label: t('medadmin.DELAYED'), value: o.medicationAdministration7d.delayed, color: colors.blue[400] },
              { label: t('medadmin.REFUSED'), value: o.medicationAdministration7d.refused, color: colors.warning[500] },
              { label: t('medadmin.MISSED'), value: o.medicationAdministration7d.missed + o.medicationAdministration7d.notAdministered, color: colors.critical[500] },
            ]} /> : <Skeleton className="h-16" />}
            {o?.totals.labTurnaroundHours !== null && o && <p className="mt-4 text-[12.5px] text-ink-500 flex items-center gap-1.5"><FlaskConical className="h-3.5 w-3.5" />{t('admin.labTat', { h: o.totals.labTurnaroundHours ?? 0 })}</p>}
          </Card>
        </div>
      </div>

      <Card padded={false} className="mt-5">
        <div className="px-5 pt-4"><SectionTitle action={<Link to="/audit" className="text-[12.5px] text-teal-700 hover:underline">{t('nav.audit')}</Link>}>{t('admin.recentActivity')}</SectionTitle></div>
        <DataTable dense rows={o?.recentActivity ?? []} loading={!o} rowKey={(r) => r.id} columns={[
          { key: 'at', header: t('common.date'), width: '170px', cell: (r) => <span className="num text-ink-700">{dt(r.at)}</span> },
          { key: 'a', header: t('audit.action'), cell: (r) => <span className="flex items-center gap-2"><StatusDot tone={r.action.startsWith('EMERGENCY') ? 'crit' : r.action.includes('REVOK') ? 'warn' : 'teal'} />{t(`auditAction.${r.action}` as TranslationKey) === `auditAction.${r.action}` ? r.action : t(`auditAction.${r.action}` as TranslationKey)}</span> },
          { key: 'actor', header: t('audit.actor'), cell: (r) => <span>{r.actor} {r.role && <Badge className="ms-1">{t(`roles.${r.role}` as TranslationKey)}</Badge>}</span> },
        ]} />
      </Card>
    </>
  );
}

export function PlatformDashboard() {
  const { t } = useI18n();
  const q = useQuery({ queryKey: ['analytics', 'platform'], queryFn: () => api().get<{ organizations: { id: string; name: string; city: string; status: string; type: string; hospitals: number; patients: number; staff: number; consultations30d: number }[]; totals: { patients: number; users: number; auditEvents: number } }>('/analytics/overview') });
  return (
    <>
      <PageHeader title={t('admin.platformTitle')} subtitle={t('admin.platformNote')} />
      {q.data && <KpiStrip items={[{ label: t('admin.organizations'), value: q.data.organizations.length }, { label: t('nav.patients'), value: q.data.totals.patients, tone: 'teal' }, { label: t('admin.kpi.accounts'), value: q.data.totals.users }, { label: t('admin.kpi.auditEvents'), value: q.data.totals.auditEvents }]} />}
      <Card padded={false} className="mt-5">
        <DataTable rows={q.data?.organizations ?? []} loading={q.isLoading} rowKey={(r) => r.id} columns={[
          { key: 'n', header: t('admin.name'), cell: (r) => <div><div className="font-medium">{r.name}</div><div className="text-[12px] text-ink-500">{r.type.replace(/_/g, ' ').toLowerCase()} · {r.city}</div></div> },
          { key: 'h', header: t('admin.hospitals'), align: 'end', cell: (r) => <span className="num">{r.hospitals}</span> },
          { key: 'p', header: t('nav.patients'), align: 'end', cell: (r) => <span className="num">{r.patients}</span> },
          { key: 's', header: t('nav.staff'), align: 'end', cell: (r) => <span className="num">{r.staff}</span> },
          { key: 'c', header: t('admin.kpi.consultations'), align: 'end', cell: (r) => <span className="num">{r.consultations30d}</span> },
          { key: 'st', header: t('common.status'), cell: (r) => <Badge tone={r.status === 'ACTIVE' ? 'ok' : 'crit'}>{r.status}</Badge> },
        ]} />
      </Card>
    </>
  );
}
