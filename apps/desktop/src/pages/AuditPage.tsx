import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, ShieldCheck, ShieldX } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DataTable, Pagination, Segmented, useConfirm } from '@/components/data';
import { Badge, Button, Card, ErrorState, PageHeader, Spinner, Tabs, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Log { id: string; occurredAt: string; actorName: string | null; actorRole: string | null; action: string; outcome: string; resourceType: string | null; patientId: string | null; metadata: Record<string, unknown> }
interface Review { id: string; medicalId: string; professional: string; reason: string; justification: string; createdAt: string; expiresAt: string; reviewOutcome: string | null; reviewedBy: string | null }
type Cat = 'ALL' | 'ACCESS' | 'CLINICAL' | 'SECURITY' | 'ADMIN';
const PAGE = 50;

/** "PATIENT_RECORD_ACCESS" → "Patient record access" when no translation exists. */
const humanize = (code: string) => code.charAt(0) + code.slice(1).toLowerCase().replace(/_/g, ' ');

export function AuditPage() {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [tab, setTab] = useState<'log' | 'emergency'>('log');
  const [page, setPage] = useState(1);
  const [cat, setCat] = useState<Cat>('ALL');
  const logs = useQuery({ queryKey: ['audit', page, cat], queryFn: () => api().get<{ items: Log[]; total: number }>('/audit', { page, pageSize: PAGE, category: cat === 'ALL' ? undefined : cat }), enabled: tab === 'log' });
  const reviews = useQuery({ queryKey: ['emergency-review'], queryFn: () => api().get<Review[]>('/emergency-access/review'), enabled: tab === 'emergency' });
  const [chain, setChain] = useState<{ ok: boolean; checked: number } | null>(null);
  const [verifying, setVerifying] = useState(false);
  const label = (a: string) => {
    const k = `auditAction.${a}`;
    const v = t(k as never);
    return v === k ? humanize(a) : v;
  };
  const verify = async () => {
    setVerifying(true);
    try {
      setChain(await api().get('/audit/verify'));
    } catch (e) {
      toast.error(e);
    } finally {
      setVerifying(false);
    }
  };
  const review = async (r: Review, outcome: 'JUSTIFIED' | 'UNJUSTIFIED') => {
    if (!(await confirm({ title: outcome === 'JUSTIFIED' ? t('audit.justified') : t('audit.unjustified'), body: `${r.professional} · ${r.medicalId}`, danger: outcome === 'UNJUSTIFIED' }))) return;
    try {
      await api().post(`/emergency-access/${r.id}/review`, { outcome });
      qc.invalidateQueries({ queryKey: ['emergency-review'] });
      toast.ok(t('common.success'));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      {element}
      <PageHeader title={t('audit.title')} actions={<>
        {chain && <Badge tone={chain.ok ? 'ok' : 'critSolid'} icon={chain.ok ? <ShieldCheck className="h-3 w-3" /> : <ShieldX className="h-3 w-3" />}>{chain.ok ? t('audit.chainOk') : t('audit.chainBroken')} · <span className="num">{chain.checked}</span></Badge>}
        <Button variant="secondary" loading={verifying} icon={<ShieldCheck className="h-4 w-4" />} onClick={verify}>{t('audit.verifyChain')}</Button>
      </>} />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'log', label: t('audit.title') }, { value: 'emergency', label: t('emergency.title') }]} />
      <div className="mt-5">
        {tab === 'log' && (logs.isError ? <ErrorState error={logs.error} /> : (
          <Card padded={false}>
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-b border-ink-100">
              <Segmented value={cat} onChange={(v) => { setCat(v); setPage(1); }} items={[
                { value: 'ALL', label: t('auditCat.all') }, { value: 'ACCESS', label: t('auditCat.access') }, { value: 'CLINICAL', label: t('auditCat.clinical') },
                { value: 'SECURITY', label: t('auditCat.security') }, { value: 'ADMIN', label: t('auditCat.admin') },
              ]} />
              <span className="text-[13px] text-ink-500 num">{logs.data?.total ?? '…'}</span>
            </div>
            <DataTable
              loading={logs.isLoading}
              rows={logs.data?.items ?? []}
              rowKey={(l) => l.id}
              dense
              empty={t('common.empty')}
              columns={[
                { key: 'date', header: t('common.date'), width: '160px', cell: (l) => <span className="num text-ink-700 whitespace-nowrap">{dt(l.occurredAt)}</span> },
                { key: 'actor', header: t('audit.actor'), width: '200px', cell: (l) => <span><span className="block">{l.actorName ?? '—'}</span>{l.actorRole && <span className="block text-xs text-ink-500">{t(`roles.${l.actorRole}` as never)}</span>}</span> },
                { key: 'action', header: t('audit.action'), cell: (l) => (
                  <span className="inline-flex items-center gap-2">
                    <span className={l.action.startsWith('EMERGENCY') || l.action === 'REFRESH_TOKEN_REUSE' ? 'text-crit-700 font-medium' : ''}>{label(l.action)}</span>
                    {l.outcome !== 'SUCCESS' && <Badge tone="warn">{l.outcome === 'DENIED' ? t('common.permissionDenied') : l.outcome}</Badge>}
                  </span>
                ) },
                { key: 'patient', header: t('auditCat.patient'), width: '110px', cell: (l) => l.patientId ? <Link to={`/patients/${l.patientId}`} className="text-teal-700 hover:underline text-[13px]">{t('common.details')}</Link> : <span className="text-ink-300">—</span> },
                { key: 'meta', header: t('common.details'), cell: (l) => <Meta m={l.metadata} /> },
              ]}
            />
            <Pagination page={page} pageSize={PAGE} total={logs.data?.total ?? 0} onPage={setPage} />
          </Card>
        ))}
        {tab === 'emergency' && (reviews.isLoading ? <Spinner /> : reviews.isError ? <ErrorState error={reviews.error} /> : (
          <div className="space-y-3">
            {reviews.data?.map((r) => (
              <Card key={r.id}>
                <div className="flex justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 font-medium"><ShieldAlert className="h-4 w-4 text-crit-500" />{r.professional} · <span className="num">{r.medicalId}</span></div>
                    <div className="text-xs text-ink-500 num mt-0.5">{dt(r.createdAt)} · {t(`emergency.${r.reason}` as never)}</div>
                    <p className="text-sm mt-2">{r.justification}</p>
                  </div>
                  <div className="text-end shrink-0">
                    {r.reviewOutcome ? <Badge tone={r.reviewOutcome === 'JUSTIFIED' ? 'ok' : 'crit'}>{r.reviewOutcome === 'JUSTIFIED' ? t('audit.justified') : t('audit.unjustified')}</Badge> : (
                      <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => review(r, 'JUSTIFIED')}>{t('audit.justified')}</Button><Button size="sm" variant="danger" onClick={() => review(r, 'UNJUSTIFIED')}>{t('audit.unjustified')}</Button></div>
                    )}
                    {r.reviewedBy && <div className="text-xs text-ink-500 mt-1">{r.reviewedBy}</div>}
                  </div>
                </div>
              </Card>
            ))}
            {!reviews.data?.length && <Card><p className="text-sm text-ink-500">{t('common.empty')}</p></Card>}
          </div>
        ))}
      </div>
    </>
  );
}

function Meta({ m }: { m: Record<string, unknown> | null }) {
  const entries = Object.entries(m ?? {}).filter(([, v]) => v !== null && v !== undefined && typeof v !== 'object').slice(0, 4);
  if (!entries.length) return <span className="text-ink-300">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {entries.map(([k, v]) => <span key={k} className="rounded bg-ink-100 px-1.5 py-0.5 text-[11.5px] text-ink-700"><span className="text-ink-500">{k}</span> {String(v)}</span>)}
    </span>
  );
}
