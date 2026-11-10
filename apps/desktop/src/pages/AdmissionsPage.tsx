import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, LogOut, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useConfirm } from '@/components/data';
import { Link } from 'react-router-dom';
import { Badge, Button, Card, cx, EmptyState, ErrorState, PageHeader, Spinner, Tabs, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';
import type { AdmissionRow } from '@/lib/types';

interface Room { id: string; number: string; department: { id: string; name: string }; beds: { id: string; label: string; status: string; occupant: { id: string; firstName: string; lastName: string } | null }[] }

export function AdmissionsPage() {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const canDischarge = useCan('admission.manage');
  const canBeds = useCan('bed.manage') || canDischarge;
  const [tab, setTab] = useState<'current' | 'beds' | 'history'>('current');
  const q = useQuery({ queryKey: ['admissions', tab === 'history' ? 'DISCHARGED' : 'ADMITTED'], queryFn: () => api().get<AdmissionRow[]>('/admissions', { status: tab === 'history' ? 'DISCHARGED' : 'ADMITTED' }), enabled: tab !== 'beds' });
  const beds = useQuery({ queryKey: ['beds'], queryFn: () => api().get<Room[]>('/beds'), enabled: tab === 'beds' });

  const { confirm, element } = useConfirm();
  const discharge = async (a: AdmissionRow) => {
    if (!(await confirm({ title: `${t('admissions.discharge')} — ${a.patient.firstName} ${a.patient.lastName}`, body: t('admx.dischargeBody'), confirmLabel: t('admissions.discharge') }))) return;
    try {
      await api().post(`/admissions/${a.id}/discharge`);
      toast.ok(`${t('admissions.discharge')} — ${a.patient.firstName} ${a.patient.lastName}`);
      qc.invalidateQueries({ queryKey: ['admissions'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (e) {
      toast.error(e);
    }
  };
  const ready = async (bedId: string) => {
    try {
      await api().post(`/beds/${bedId}/status`, { status: 'AVAILABLE' });
      qc.invalidateQueries({ queryKey: ['beds'] });
    } catch (e) {
      toast.error(e);
    }
  };

  const byDep = new Map<string, Room[]>();
  for (const r of beds.data ?? []) byDep.set(r.department.name, [...(byDep.get(r.department.name) ?? []), r]);

  return (
    <>
      {element}
      <PageHeader title={t('admissions.title')} />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'current', label: t('admissions.current') }, { value: 'beds', label: t('nav.beds') }, { value: 'history', label: t('admx.recentDischarges') }]} />
      <div className="mt-5">
        {tab !== 'beds' && (q.isLoading ? <Spinner /> : q.isError ? <ErrorState error={q.error} /> : !q.data?.length ? <EmptyState icon={<BedDouble className="h-8 w-8" />} title={t('common.empty')} /> : (
          <Card padded={false}>
            <table className="w-full text-sm">
              <thead><tr className="border-b border-ink-100 text-xs text-ink-500"><th className="text-start font-medium px-5 py-2">{t('admissions.bed')}</th><th className="text-start font-medium">{t('auditCat.patient')}</th><th className="text-start font-medium">{t('admissions.department')}</th><th className="text-start font-medium">{t('admissions.attending')}</th><th className="text-start font-medium">{t('admissions.admittedAt')}</th><th /></tr></thead>
              <tbody className="divide-y divide-ink-100">
                {q.data.map((a) => (
                  <tr key={a.id}>
                    <td className="px-5 py-3 num">{a.bed ?? '—'}</td>
                    <td><Link className="font-medium hover:text-teal-700" to={`/patients/${a.patient.id}`}>{a.patient.firstName} {a.patient.lastName}</Link>{a.reason && <div className="text-xs text-ink-500">{a.reason}</div>}</td>
                    <td>{a.department}</td>
                    <td>{a.attending}</td>
                    <td className="num text-ink-700">{dt(a.admittedAt)}{a.dischargedAt && <div className="text-xs text-ink-500">→ {dt(a.dischargedAt)}</div>}</td>
                    <td className="pe-5 text-end">
                      {tab === 'current' && canDischarge && (a.hasDischargeSummary ? <Button size="sm" variant="secondary" icon={<LogOut className="h-4 w-4" />} onClick={() => discharge(a)}>{t('admissions.discharge')}</Button> : <Badge>{t('admissions.summary')} …</Badge>)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
        {tab === 'beds' && (beds.isLoading ? <Spinner /> : (
          <div className="space-y-5">
            {[...byDep.entries()].map(([dep, rooms]) => (
              <Card key={dep} title={dep}>
                <div className="grid grid-cols-4 gap-3">
                  {rooms.flatMap((r) => r.beds.map((b) => (
                    <div key={b.id} className={cx('rounded-md border px-3 py-2.5', b.status === 'AVAILABLE' ? 'border-ok-500/30 bg-ok-50/50' : b.status === 'OCCUPIED' ? 'border-teal-300 bg-teal-50/50' : b.status === 'CLEANING' ? 'border-warn-500/30 bg-warn-50/60' : 'border-ink-200 bg-ink-100/40')}>
                      <div className="flex justify-between items-center"><span className="num font-semibold">{r.number}-{b.label}</span><span className="text-[11px] text-ink-500">{t(`admissions.${b.status}` as never)}</span></div>
                      {b.occupant ? <Link to={`/patients/${b.occupant.id}`} className="text-sm hover:text-teal-700 block truncate mt-1">{b.occupant.firstName} {b.occupant.lastName}</Link> : <div className="text-sm text-ink-400 mt-1">—</div>}
                      {b.status === 'CLEANING' && canBeds && <Button size="sm" variant="ghost" className="mt-1 -ms-2" icon={<Sparkles className="h-3.5 w-3.5" />} onClick={() => ready(b.id)}>{t('admissions.markClean')}</Button>}
                    </div>
                  )))}
                </div>
              </Card>
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
