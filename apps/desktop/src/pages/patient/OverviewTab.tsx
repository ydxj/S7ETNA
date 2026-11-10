import type { TranslationKey } from '@s7etna/i18n';
import { VITAL_SIGNS, type VitalSignCode } from '@s7etna/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { Sparkline } from '@/components/charts';
import { SectionTitle, Skeleton } from '@/components/data';
import { Badge, Button, Card, cx, Dialog, EmptyState, Field, Input, Select, toast, VerificationBadge } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';
import type { Summary } from '@/lib/types';

interface Obs { code: VitalSignCode; valueNumeric: number; effectiveAt: string; interpretation: string }
interface Lab { id: string; validatedAt: string | null; status: string; results: { id: string; testName: string; value: string; unit: string | null; referenceRange: string | null; flag: string }[] }
interface Dx { id: string; code: string | null; description: string; status: string; recordedAt: string; authorName: string | null }

const TREND_CODES: VitalSignCode[] = ['SYSTOLIC_BP', 'DIASTOLIC_BP', 'HEART_RATE', 'TEMPERATURE', 'SPO2', 'RESPIRATORY_RATE', 'GLUCOSE', 'PAIN_SCORE'];
const HISTORY_CATS = ['CHRONIC', 'SURGICAL_HISTORY', 'FAMILY_HISTORY', 'RISK_FACTOR'];

export function OverviewTab({ s }: { s: Summary }) {
  const { t, d, dt } = useI18n();
  const id = s.patient.id;
  const canAllergy = useCan('allergy.record');
  const canCondition = useCan('condition.record');
  const [dlg, setDlg] = useState<'allergy' | 'condition' | null>(null);
  const obs = useQuery({ queryKey: ['patient', id, 'observations'], queryFn: () => api().get<Obs[]>(`/patients/${id}/observations`) });
  const labs = useQuery({ queryKey: ['patient', id, 'labs'], queryFn: () => api().get<Lab[]>(`/patients/${id}/lab-orders`) });
  const dx = useQuery({ queryKey: ['patient', id, 'diagnoses'], queryFn: () => api().get<Dx[]>(`/patients/${id}/diagnoses`) });
  const conds = useQuery({ queryKey: ['patient', id, 'conditions'], queryFn: () => api().get<{ id: string; name: string; code: string | null; category: string; verification: string; status: string }[]>(`/patients/${id}/conditions`) });
  const c = s.clinical!;

  const series = (code: VitalSignCode) => (obs.data ?? []).filter((o) => o.code === code).slice(0, 12).reverse();
  const latestLab = (labs.data ?? []).find((l) => l.status === 'VALIDATED');

  return (
    <div className="space-y-5">
      <Card padded={false}>
        <div className="px-5 pt-4"><SectionTitle sub={t('overview.trendsSub')}>{t('overview.trends')}</SectionTitle></div>
        {obs.isLoading ? <Skeleton className="h-28 m-5" /> : !obs.data?.length ? <EmptyState title={t('common.empty')} /> : (
          <div className="grid grid-cols-4 border-t border-ink-100">
            {TREND_CODES.filter((k) => series(k).length).map((k, i) => {
              const v = series(k);
              const last = v[v.length - 1];
              const range = VITAL_SIGNS[k].normal;
              return (
                <div key={k} className={cx('px-5 py-3.5 border-ink-100', i % 4 !== 3 && 'border-e', i >= 4 && 'border-t')}>
                  <div className="text-[12px] text-ink-500">{t(`vitals.${k}` as TranslationKey)}</div>
                  <div className="flex items-end justify-between gap-2 mt-1">
                    <div className={cx('num text-[20px] font-semibold leading-none', last.interpretation === 'ABNORMAL' && 'text-warn-700')}>{last.valueNumeric}<span className="text-[11px] font-normal text-ink-500 ms-1">{VITAL_SIGNS[k].unit}</span></div>
                    <Sparkline values={v.map((x) => x.valueNumeric)} color={last.interpretation === 'ABNORMAL' ? '#B7791F' : '#1F7F76'} />
                  </div>
                  <div className="text-[11px] text-ink-400 mt-1 num">{t('overview.normal')} {range[0]}–{range[1]} · {dt(last.effectiveAt)}</div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-2 gap-5">
        <Card title={t('overview.problems')} padded={false} action={canCondition && <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setDlg('condition')}>{t('common.add')}</Button>}>
          {dx.isLoading ? <Skeleton className="h-24 m-4" /> : (
            <ul className="divide-y divide-ink-100">
              {(dx.data ?? []).filter((x, i, all) => x.status === 'ACTIVE' && all.findIndex((y) => y.status === 'ACTIVE' && (y.code ?? y.description) === (x.code ?? x.description)) === i).slice(0, 6).map((x) => (
                <li key={x.id} className="px-5 py-2.5 flex items-center gap-3">
                  <span className="num text-[12px] text-ink-500 w-14">{x.code ?? '—'}</span>
                  <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium truncate">{x.description}</span><span className="block text-[12px] text-ink-500">{x.authorName} · <span className="num">{d(x.recordedAt)}</span></span></span>
                </li>
              ))}
              {!dx.data?.some((x) => x.status === 'ACTIVE') && <li><EmptyState title={t('common.empty')} /></li>}
            </ul>
          )}
        </Card>

        <Card title={t('overview.latestResults')} padded={false}>
          {labs.isLoading ? <Skeleton className="h-24 m-4" /> : !latestLab ? <EmptyState title={t('common.empty')} /> : (
            <>
              <div className="px-5 pt-1 pb-2 text-[12px] text-ink-500 num">{latestLab.validatedAt && dt(latestLab.validatedAt)}</div>
              <table className="w-full text-[13px]">
                <tbody>
                  {latestLab.results.map((r) => (
                    <tr key={r.id} className="border-t border-ink-100">
                      <td className="ps-5 py-2 text-ink-700">{r.testName}</td>
                      <td className={cx('py-2 num font-semibold text-end', r.flag !== 'NORMAL' && 'text-crit-700')}>{r.value} <span className="font-normal text-ink-500">{r.unit}</span></td>
                      <td className="pe-5 py-2 text-end text-[11.5px] text-ink-400 num w-28">{r.referenceRange}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </Card>
      </div>

      <Card title={t('overview.history')} action={<div className="flex gap-1">{canAllergy && <Button size="sm" variant="ghost" icon={<Plus className="h-4 w-4" />} onClick={() => setDlg('allergy')}>{t('patient.allergies')}</Button>}</div>}>
        <div className="grid grid-cols-4 gap-5">
          {HISTORY_CATS.map((cat) => {
            const list = (conds.data ?? c.conditions).filter((x) => x.category === cat && x.status === 'ACTIVE');
            return (
              <div key={cat}>
                <div className="text-[12px] font-semibold text-ink-500 mb-2">{t(`history.${cat}` as TranslationKey)}</div>
                {list.length ? <ul className="space-y-2">{list.map((x) => <li key={x.id} className="text-[13px]"><div>{x.name}</div><div className="mt-0.5"><VerificationBadge v={x.verification} /></div></li>)}</ul> : <p className="text-[12.5px] text-ink-400">{t('common.none')}</p>}
              </div>
            );
          })}
        </div>
      </Card>

      {c.recentEncounters.length > 0 && (
        <Card title={t('doctor.recentConsultations')} padded={false}>
          <ul className="divide-y divide-ink-100">
            {c.recentEncounters.map((e) => (
              <li key={e.id} className="px-5 py-2.5 flex items-center gap-4 text-[13px]">
                <span className="num text-ink-500 w-28">{d(e.startedAt)}</span>
                <span className="flex-1">{e.chiefComplaint}</span>
                <Badge>{t(`encounterType.${e.type}` as TranslationKey)}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {dlg && <RecordDialog kind={dlg} patientId={id} onClose={() => setDlg(null)} />}
    </div>
  );
}

function RecordDialog({ kind, patientId, onClose }: { kind: 'allergy' | 'condition'; patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', code: '', reaction: '', severity: 'MODERATE', verification: 'PROFESSIONALLY_VERIFIED', category: 'CHRONIC' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      if (kind === 'allergy') await api().post('/allergies', { patientId, substance: f.name, reaction: f.reaction || undefined, severity: f.severity, verification: f.verification });
      else await api().post('/conditions', { patientId, name: f.name, code: f.code || undefined, category: f.category, severity: f.severity, verification: f.verification });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      toast.ok(t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={kind === 'allergy' ? t('patient.allergies') : t('patient.conditions')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={f.name.trim().length < 2} onClick={save}>{t('common.save')}</Button></>}>
      <div className="space-y-4">
        <Field label={kind === 'allergy' ? t('clinical.substance') : t('clinical.description')} required><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus /></Field>
        {kind === 'allergy' ? <Field label={t('clinical.reaction')}><Input value={f.reaction} onChange={(e) => setF({ ...f, reaction: e.target.value })} /></Field> : (
          <div className="grid grid-cols-2 gap-3">
            <Field label={t('clinical.code')}><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} placeholder="E11" /></Field>
            <Field label={t('clinical.category')}><Select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })}>{HISTORY_CATS.map((x) => <option key={x} value={x}>{t(`history.${x}` as TranslationKey)}</option>)}</Select></Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('clinical.severity')}><Select value={f.severity} onChange={(e) => setF({ ...f, severity: e.target.value })}>{['LOW', 'MODERATE', 'HIGH', 'CRITICAL'].map((x) => <option key={x} value={x}>{t(`severity.${x}` as TranslationKey)}</option>)}</Select></Field>
          <Field label={t('common.status')}><Select value={f.verification} onChange={(e) => setF({ ...f, verification: e.target.value })}><option value="PROFESSIONALLY_VERIFIED">{t('common.verified')}</option><option value="PATIENT_REPORTED">{t('common.patientReported')}</option><option value="IMPORTED">{t('common.imported')}</option></Select></Field>
        </div>
      </div>
    </Dialog>
  );
}
