import type { MedicationDose } from '@s7etna/shared-types';
import { relativeDue } from '@s7etna/shared-utilities';
import { useQuery } from '@tanstack/react-query';
import { BedDouble, Pill } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Card, cx, EmptyState, ErrorState, PageHeader, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Row { patient: { id: string; medicalId: string; firstName: string; lastName: string }; admissionId: string; department: string; bed: string | null; doses: MedicationDose[] }

export function WorklistPage() {
  const { t, tm } = useI18n();
  const q = useQuery({ queryKey: ['worklist'], queryFn: () => api().get<Row[]>('/medication-administrations/worklist'), refetchInterval: 30_000 });
  return (
    <>
      <PageHeader title={t('medadmin.title')} subtitle={t('medadmin.disclaimer')} />
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : !q.data?.length ? <EmptyState icon={<BedDouble className="h-8 w-8" />} title={t('common.empty')} /> : (
        <div className="grid grid-cols-2 gap-5">
          {q.data.map((r) => {
            const pending = r.doses.length;
            const overdue = r.doses.filter((d) => relativeDue(d.scheduledAt) === 'OVERDUE').length;
            return (
              <Card key={r.admissionId} padded={false}>
                <Link to={`/patients/${r.patient.id}`} className="flex items-center gap-3 px-5 py-4 border-b border-ink-100 hover:bg-canvas rounded-t-lg">
                  <span className="num text-xs rounded bg-ink-100 px-1.5 py-0.5">{r.bed ?? '—'}</span>
                  <span className="flex-1"><span className="block font-medium">{r.patient.firstName} {r.patient.lastName}</span><span className="block text-xs text-ink-500">{r.department}</span></span>
                  {overdue > 0 && <Badge tone="crit">{overdue} {t('medadmin.overdue')}</Badge>}
                  <Badge tone={pending ? 'warn' : 'ok'}>{pending}</Badge>
                </Link>
                {pending ? (
                  <ul className="divide-y divide-ink-100">
                    {r.doses.slice(0, 5).map((d) => {
                      const due = relativeDue(d.scheduledAt);
                      return (
                        <li key={d.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                          <span className={cx('num w-12 font-medium', due === 'OVERDUE' ? 'text-crit-700' : due === 'DUE' ? 'text-warn-700' : 'text-ink-500')}>{tm(d.scheduledAt)}</span>
                          <span className="flex-1">{d.medicationName} <span className="text-ink-500 num">· {d.doseAmount} {d.doseUnit} · {d.route}</span></span>
                          {d.warnings.length > 0 && <Badge tone="crit">!</Badge>}
                        </li>
                      );
                    })}
                  </ul>
                ) : <EmptyState icon={<Pill className="h-6 w-6" />} title={t('medadmin.noDoses')} />}
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
