import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FlaskConical } from 'lucide-react';
import { useState } from 'react';
import { Segmented } from '@/components/data';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, PageHeader, Spinner, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Order {
  id: string; status: string; priority: string; version: number; requestedAt: string; requestedBy: string; clinicalInfo: string | null;
  patient: { medicalId: string; firstName: string; lastName: string; dateOfBirth: string; sex: string };
  tests: { code: string; name: string; unit?: string | null; referenceText?: string | null }[];
}

export function LabPage() {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['lab-worklist'], queryFn: () => api().get<Order[]>('/laboratory/orders'), refetchInterval: 30_000 });
  const [entry, setEntry] = useState<Order | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'REQUESTED' | 'ACTIVE' | 'RESULTED'>('ALL');
  const n = (f: typeof filter) => (q.data ?? []).filter((o) => match(o.status, f)).length;
  const rows = (q.data ?? []).filter((o) => match(o.status, filter));
  const move = async (o: Order, status: string) => {
    try {
      await api().post(`/laboratory/orders/${o.id}/status`, { status, version: o.version });
      qc.invalidateQueries({ queryKey: ['lab-worklist'] });
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      <PageHeader title={t('lab.title')} subtitle={t('lab.requests')} actions={<Segmented value={filter} onChange={setFilter} items={[{ value: 'ALL', label: t('staffx.all'), count: q.data?.length }, { value: 'REQUESTED', label: t('mx.labStatus.REQUESTED'), count: n('REQUESTED') }, { value: 'ACTIVE', label: t('mx.labStatus.IN_PROGRESS'), count: n('ACTIVE') }, { value: 'RESULTED', label: t('mx.labStatus.RESULTED'), count: n('RESULTED') }]} />} />
      {q.isLoading ? <Spinner /> : q.isError ? <ErrorState error={q.error} /> : !q.data?.length ? <EmptyState icon={<FlaskConical className="h-8 w-8" />} title={t('common.empty')} /> : (
        <Card padded={false}>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-ink-100 text-xs text-ink-500"><th className="text-start font-medium px-5 py-2">{t('common.date')}</th><th className="text-start font-medium">{t('auditCat.patient')}</th><th className="text-start font-medium">{t('lab.test')}</th><th className="text-start font-medium">{t('lab.priority')}</th><th className="text-start font-medium">{t('common.status')}</th><th /></tr></thead>
            <tbody className="divide-y divide-ink-100">
              {rows.map((o) => (
                <tr key={o.id}>
                  <td className="px-5 py-3 num text-ink-700">{dt(o.requestedAt)}<div className="text-xs text-ink-500">{o.requestedBy}</div></td>
                  <td><div className="font-medium">{o.patient.firstName} {o.patient.lastName}</div><div className="text-xs text-ink-500 num">{o.patient.medicalId}</div></td>
                  <td>{o.tests.map((x) => x.name).join(', ')}{o.clinicalInfo && <div className="text-xs text-ink-500">{o.clinicalInfo}</div>}</td>
                  <td>{o.priority === 'URGENT' ? <Badge tone="crit">{t('lab.URGENT')}</Badge> : <Badge>{t('lab.ROUTINE')}</Badge>}</td>
                  <td><Badge tone="blue">{t(`lab.${o.status}` as never)}</Badge></td>
                  <td className="pe-5 text-end">
                    {o.status === 'REQUESTED' && <Button size="sm" variant="secondary" onClick={() => move(o, 'RECEIVED')}>{t('lab.receive')}</Button>}
                    {o.status === 'RECEIVED' && <Button size="sm" variant="secondary" onClick={() => move(o, 'IN_PROGRESS')}>{t('lab.start')}</Button>}
                    {o.status === 'IN_PROGRESS' && <Button size="sm" onClick={() => setEntry(o)}>{t('lab.enterResult')}</Button>}
                    {o.status === 'RESULTED' && <span className="text-xs text-ink-500">{t('lab.awaitingValidation')}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      {entry && <ResultDialog order={entry} onClose={() => setEntry(null)} />}
    </>
  );
}

function ResultDialog({ order, onClose }: { order: Order; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [vals, setVals] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post(`/laboratory/orders/${order.id}/results`, { version: order.version, results: Object.entries(vals).filter(([, v]) => v.trim()).map(([testCode, value]) => ({ testCode, value: value.trim() })) });
      qc.invalidateQueries({ queryKey: ['lab-worklist'] });
      toast.ok(t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={`${t('lab.enterResult')} — ${order.patient.firstName} ${order.patient.lastName}`} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!order.tests.every((x) => vals[x.code]?.trim())} onClick={save}>{t('common.save')}</Button></>}>
      <div className="space-y-3">
        {order.tests.map((x) => <Field key={x.code} label={`${x.name}${x.unit ? ` (${x.unit})` : ''}`}><Input className="num" value={vals[x.code] ?? ''} onChange={(e) => setVals({ ...vals, [x.code]: e.target.value })} /></Field>)}
      </div>
    </Dialog>
  );
}

function match(status: string, f: 'ALL' | 'REQUESTED' | 'ACTIVE' | 'RESULTED') {
  if (f === 'ALL') return true;
  if (f === 'ACTIVE') return status === 'RECEIVED' || status === 'IN_PROGRESS';
  return status === f;
}
