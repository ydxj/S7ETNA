import { useQuery } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, cx, EmptyState, ErrorState, Spinner } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';
import { LabRequestDialog } from './ConsultationsTab';

interface LabOrder {
  id: string; status: string; priority: string; requestedAt: string; validatedAt: string | null; requestedBy: string; validatedBy: string | null;
  tests: { code: string; name: string }[]; results: { id: string; testName: string; value: string; unit: string | null; referenceRange: string | null; flag: string }[];
}

export function LabsTab({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const canOrder = useCan('lab.order.create');
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['patient', patientId, 'labs'], queryFn: () => api().get<LabOrder[]>(`/patients/${patientId}/lab-orders`) });
  return (
    <Card title={t('patient.labs')} padded={false} action={canOrder && <Button size="sm" icon={<FlaskConical className="h-4 w-4" />} onClick={() => setOpen(true)}>{t('clinical.labRequest')}</Button>}>
      {q.isLoading ? <Spinner /> : q.isError ? <div className="p-4"><ErrorState error={q.error} /></div> : !q.data?.length ? <EmptyState icon={<FlaskConical className="h-8 w-8" />} title={t('common.empty')} /> : (
        <ul className="divide-y divide-ink-100">
          {q.data.map((o) => (
            <li key={o.id} className="px-5 py-4">
              <div className="flex justify-between gap-3">
                <div>
                  <div className="font-medium">{o.tests.map((x) => x.name).join(', ')}</div>
                  <div className="text-xs text-ink-500">{o.requestedBy} · <span className="num">{dt(o.requestedAt)}</span>{o.validatedBy ? ` · ${t('lab.VALIDATED')}: ${o.validatedBy}` : ''}</div>
                </div>
                <div className="flex gap-1.5 items-start">
                  {o.priority === 'URGENT' && <Badge tone="crit">{t('lab.URGENT')}</Badge>}
                  <Badge tone={o.status === 'VALIDATED' ? 'ok' : 'blue'}>{t(`lab.${o.status}` as never)}</Badge>
                </div>
              </div>
              {o.results.length > 0 && (
                <table className="mt-3 w-full text-sm">
                  <tbody className="divide-y divide-ink-100/70">
                    {o.results.map((r) => (
                      <tr key={r.id}>
                        <td className="py-1.5 text-ink-700">{r.testName}</td>
                        <td className={cx('py-1.5 num font-medium', r.flag !== 'NORMAL' && 'text-crit-700')}>{r.value} {r.unit}</td>
                        <td className="py-1.5 text-xs text-ink-500 num">{r.referenceRange}</td>
                        <td className="py-1.5 text-end">{r.flag !== 'NORMAL' && <Badge tone="crit">{r.flag}</Badge>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </li>
          ))}
        </ul>
      )}
      {open && <LabRequestDialog patientId={patientId} onClose={() => setOpen(false)} />}
    </Card>
  );
}
