import { checkVital, VITAL_SIGNS, type VitalSignCode } from '@s7etna/validation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartPulse, NotebookPen } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, cx, Dialog, EmptyState, Field, Input, Spinner, Textarea, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';

interface Obs { id: string; code: VitalSignCode; valueNumeric: number; unit: string; interpretation: string; effectiveAt: string; authorName: string }
interface Note { id: string; kind: string; content: string; authorName: string; recordedAt: string; confidential: boolean }

const CODES: VitalSignCode[] = ['HEART_RATE', 'SYSTOLIC_BP', 'DIASTOLIC_BP', 'TEMPERATURE', 'RESPIRATORY_RATE', 'SPO2', 'GLUCOSE', 'PAIN_SCORE'];

export function VitalsTab({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const canVitals = useCan('observation.create');
  const canNursing = useCan('nursing_note.create');
  const canClinical = useCan('clinical_note.create');
  const [vOpen, setVOpen] = useState(false);
  const [nOpen, setNOpen] = useState(false);
  const obs = useQuery({ queryKey: ['patient', patientId, 'observations'], queryFn: () => api().get<Obs[]>(`/patients/${patientId}/observations`) });
  const notes = useQuery({ queryKey: ['patient', patientId, 'notes'], queryFn: () => api().get<Note[]>(`/patients/${patientId}/notes`) });

  // Group observations taken at the same moment into one row
  const rows = new Map<string, { at: string; author: string; values: Partial<Record<VitalSignCode, Obs>> }>();
  for (const o of obs.data ?? []) {
    const k = o.effectiveAt;
    const r = rows.get(k) ?? { at: o.effectiveAt, author: o.authorName, values: {} };
    r.values[o.code] = o;
    rows.set(k, r);
  }

  return (
    <div className="space-y-5">
      <Card title={t('vitals.title')} padded={false} action={canVitals && <Button size="sm" icon={<HeartPulse className="h-4 w-4" />} onClick={() => setVOpen(true)}>{t('vitals.record')}</Button>}>
        {obs.isLoading ? <Spinner /> : !rows.size ? <EmptyState title={t('common.empty')} /> : (
          <div className="overflow-x-auto scroll-thin">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-ink-100 text-xs text-ink-500">
                <th className="text-start font-medium px-5 py-2">{t('common.date')}</th>
                {CODES.map((c) => <th key={c} className="text-start font-medium px-3 whitespace-nowrap">{t(`vitals.${c}` as never)}</th>)}
                <th className="text-start font-medium px-3">{t('clinical.author')}</th>
              </tr></thead>
              <tbody className="divide-y divide-ink-100">
                {[...rows.values()].map((r) => (
                  <tr key={r.at}>
                    <td className="px-5 py-2.5 num whitespace-nowrap text-ink-700">{dt(r.at)}</td>
                    {CODES.map((c) => {
                      const v = r.values[c];
                      return <td key={c} className={cx('px-3 num', v?.interpretation === 'ABNORMAL' && 'text-warn-700 font-semibold')}>{v ? `${v.valueNumeric}` : '—'}</td>;
                    })}
                    <td className="px-3 text-ink-500">{r.author}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title={`${t('patient.nursing')} · ${t('clinical.note')}`} padded={false} action={(canNursing || canClinical) && <Button size="sm" variant="secondary" icon={<NotebookPen className="h-4 w-4" />} onClick={() => setNOpen(true)}>{t('clinical.addNote')}</Button>}>
        {notes.isLoading ? <Spinner /> : !notes.data?.length ? <EmptyState title={t('common.empty')} /> : (
          <ul className="divide-y divide-ink-100">
            {notes.data.map((n) => (
              <li key={n.id} className="px-5 py-3">
                <div className="flex justify-between text-xs text-ink-500"><span>{n.authorName} · {n.kind === 'NURSING' ? t('vitals.nursingNote') : t('clinical.note')}</span><span className="num">{dt(n.recordedAt)}</span></div>
                <p className="mt-1 text-sm whitespace-pre-wrap">{n.content}</p>
                {n.confidential && <Badge tone="warn" className="mt-1">{t('patient.confidential')}</Badge>}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {vOpen && <VitalsDialog patientId={patientId} onClose={() => setVOpen(false)} />}
      {nOpen && <NoteDialog patientId={patientId} nursing={canNursing && !canClinical} onClose={() => setNOpen(false)} />}
    </div>
  );
}

export function VitalsDialog({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [vals, setVals] = useState<Partial<Record<VitalSignCode, string>>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const entries = Object.entries(vals).filter(([, v]) => v !== '' && v !== undefined) as [VitalSignCode, string][];
  const invalid = entries.some(([c, v]) => checkVital(c, Number(v)) === 'INVALID');
  const save = async () => {
    setBusy(true);
    try {
      const r = await api().post<{ abnormal: string[] }>('/observations', { patientId, vitals: entries.map(([code, v]) => ({ code, value: Number(v) })), note: note || undefined });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      toast.ok(r.abnormal.length ? `${t('common.success')} — ${t('vitals.outOfRange')}: ${r.abnormal.map((c) => t(`vitals.${c}` as never)).join(', ')}` : t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('vitals.record')} width="max-w-2xl" footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!entries.length || invalid} onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-3 gap-3">
        {CODES.concat(['WEIGHT']).map((c) => {
          const v = vals[c];
          const st = v ? checkVital(c, Number(v)) : null;
          return (
            <Field key={c} label={`${t(`vitals.${c}` as never)} (${VITAL_SIGNS[c].unit})`} error={st === 'INVALID' ? t('vitals.invalid') : undefined} hint={st === 'ABNORMAL' ? t('vitals.outOfRange') : undefined}>
              <Input type="number" step="any" value={v ?? ''} onChange={(e) => setVals({ ...vals, [c]: e.target.value })} className={cx('num', st === 'ABNORMAL' && 'border-warn-500')} />
            </Field>
          );
        })}
      </div>
      <Field label={t('vitals.nursingNote')} className="mt-4"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Dialog>
  );
}

function NoteDialog({ patientId, nursing, onClose }: { patientId: string; nursing: boolean; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [content, setContent] = useState('');
  const [confidential, setConfidential] = useState(false);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post(nursing ? '/nursing-notes' : '/clinical-notes', { patientId, content, ...(nursing ? {} : { confidential }) });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={nursing ? t('vitals.nursingNote') : t('clinical.addNote')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={content.trim().length < 2} onClick={save}>{t('common.save')}</Button></>}>
      <Textarea autoFocus rows={6} value={content} onChange={(e) => setContent(e.target.value)} />
      {!nursing && <label className="flex items-center gap-2 mt-3 text-sm"><input type="checkbox" className="accent-teal-600" checked={confidential} onChange={(e) => setConfidential(e.target.checked)} />{t('patient.confidential')}</label>}
    </Dialog>
  );
}
