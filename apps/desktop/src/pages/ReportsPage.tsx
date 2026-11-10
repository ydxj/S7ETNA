import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { useState } from 'react';
import { DataTable, downloadCsv, Segmented } from '@/components/data';
import { Button, Card, ErrorState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Report { from: string; to: string; days: number; rows: { department: string; code: string; consultations: number; admissions: number; discharges: number; averageLengthOfStayDays: number | null; noShowRate: number | null; appointments: number }[] }

/** Operational activity per department — aggregates only, exportable to CSV (Excel-compatible). */
export function ReportsPage() {
  const { t, d } = useI18n();
  const [days, setDays] = useState<'7' | '30' | '90' | '365'>('30');
  const q = useQuery({ queryKey: ['report', days], queryFn: () => api().get<Report>('/analytics/report', { days }) });
  const rows = q.data?.rows ?? [];
  const total = rows.reduce((a, r) => ({ c: a.c + r.consultations, ad: a.ad + r.admissions, di: a.di + r.discharges, ap: a.ap + r.appointments }), { c: 0, ad: 0, di: 0, ap: 0 });
  const exportCsv = () => downloadCsv(`s7etna-activite-${days}j.csv`, [t('admissions.department'), t('admin.code'), t('admin.kpi.consultations'), t('reports.admissions'), t('reports.discharges'), t('reports.los'), t('nav.appointments'), t('reports.noShow')],
    rows.map((r) => [r.department, r.code, r.consultations, r.admissions, r.discharges, r.averageLengthOfStayDays, r.appointments, r.noShowRate]));
  return (
    <>
      <PageHeader title={t('reports.title')} subtitle={q.data ? `${d(q.data.from)} → ${d(q.data.to)}` : ' '} actions={<>
        <Segmented value={days} onChange={setDays} items={[{ value: '7', label: '7 j' }, { value: '30', label: '30 j' }, { value: '90', label: '90 j' }, { value: '365', label: '12 m' }]} />
        <Button variant="secondary" icon={<Download className="h-4 w-4" />} disabled={!rows.length} onClick={exportCsv}>{t('reports.export')}</Button>
      </>} />
      {q.isError ? <ErrorState error={q.error} /> : (
        <Card padded={false}>
          <DataTable rows={rows} loading={q.isLoading} rowKey={(r) => r.code} columns={[
            { key: 'd', header: t('admissions.department'), cell: (r) => <span className="font-medium">{r.department}</span> },
            { key: 'c', header: t('admin.kpi.consultations'), align: 'end', cell: (r) => <span className="num">{r.consultations}</span> },
            { key: 'a', header: t('reports.admissions'), align: 'end', cell: (r) => <span className="num">{r.admissions}</span> },
            { key: 'di', header: t('reports.discharges'), align: 'end', cell: (r) => <span className="num">{r.discharges}</span> },
            { key: 'los', header: t('reports.los'), align: 'end', cell: (r) => <span className="num">{r.averageLengthOfStayDays ?? '—'}</span> },
            { key: 'ap', header: t('nav.appointments'), align: 'end', cell: (r) => <span className="num">{r.appointments}</span> },
            { key: 'ns', header: t('reports.noShow'), align: 'end', cell: (r) => <span className={r.noShowRate && r.noShowRate > 15 ? 'num text-warn-700 font-semibold' : 'num'}>{r.noShowRate === null ? '—' : `${r.noShowRate} %`}</span> },
          ]} />
          {rows.length > 0 && (
            <div className="grid grid-cols-[1fr_repeat(6,minmax(0,110px))] gap-3 px-5 py-3 border-t border-ink-200 bg-canvas text-[13px] font-semibold">
              <span>{t('reports.total')}</span><span className="num text-end">{total.c}</span><span className="num text-end">{total.ad}</span><span className="num text-end">{total.di}</span><span /><span className="num text-end">{total.ap}</span><span />
            </div>
          )}
        </Card>
      )}
      <p className="mt-3 text-[12.5px] text-ink-500">{t('reports.note')}</p>
    </>
  );
}
