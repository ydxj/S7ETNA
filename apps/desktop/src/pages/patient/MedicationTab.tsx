import type { AdministrationStatus, MedicationDose } from '@s7etna/shared-types';
import { ADMINISTRATION_STATUSES, ROUTES } from '@s7etna/shared-types';
import { relativeDue } from '@s7etna/shared-utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, CheckCircle2, Clock, FilePlus2, Pill, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, cx, Dialog, EmptyState, ErrorState, Field, Input, Select, Spinner, Textarea, toast } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';
import type { Summary } from '@/lib/types';
import { PatientIdentityCard } from '../IdentifyPage';

type Dose = MedicationDose & { version: number };

export function MedicationTab({ patientId, s }: { patientId: string; s: Summary }) {
  const { t } = useI18n();
  const canAdminister = useCan('medadmin.record');
  const canPrescribe = useCan('prescription.create');
  const [rxOpen, setRxOpen] = useState(false);
  const [dose, setDose] = useState<Dose | null>(null);
  return (
    <div className="space-y-5">
      <DoseSchedule patientId={patientId} onAdminister={canAdminister ? setDose : undefined} />
      <Prescriptions patientId={patientId} action={canPrescribe && <Button size="sm" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => setRxOpen(true)}>{t('clinical.newPrescription')}</Button>} />
      <AdministrationHistory patientId={patientId} />
      {rxOpen && <PrescriptionDialog patientId={patientId} onClose={() => setRxOpen(false)} />}
      {dose && <AdministerDialog dose={dose} s={s} onClose={() => setDose(null)} />}
    </div>
  );
}

export function DoseSchedule({ patientId, onAdminister }: { patientId: string; onAdminister?: (d: Dose) => void }) {
  const { t, tm, d } = useI18n();
  const q = useQuery({ queryKey: ['patient', patientId, 'doses'], queryFn: () => api().get<Dose[]>(`/patients/${patientId}/doses`), refetchInterval: 60_000 });
  return (
    <Card title={t('medadmin.title')} padded={false}>
      {q.isLoading ? <Spinner /> : q.isError ? <div className="p-4"><ErrorState error={q.error} /></div> : !q.data?.length ? <EmptyState icon={<Pill className="h-8 w-8" />} title={t('medadmin.noDoses')} /> : (
        <ul className="divide-y divide-ink-100">
          {q.data.map((x) => {
            const due = relativeDue(x.scheduledAt);
            const done = !!x.administration;
            return (
              <li key={x.id} className="flex items-center gap-4 px-5 py-3">
                <div className={cx('w-16 text-center rounded-md py-1.5 num', done ? 'bg-ink-100 text-ink-500' : due === 'OVERDUE' ? 'bg-crit-50 text-crit-700' : due === 'DUE' ? 'bg-warn-50 text-warn-700' : 'bg-teal-50 text-teal-700')}>
                  <div className="text-[15px] font-semibold leading-tight">{tm(x.scheduledAt)}</div>
                  <div className="text-[10px]">{d(x.scheduledAt).split(' ').slice(0, 2).join(' ')}</div>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-medium">{x.medicationName}</div>
                  <div className="text-xs text-ink-500 num">{x.doseAmount} {x.doseUnit} · {x.route} · {x.frequencyLabel} · {x.prescriber}</div>
                  {x.instructions && <div className="text-xs text-ink-700 mt-0.5">{x.instructions}</div>}
                  {x.warnings.length > 0 && <div className="mt-1"><Badge tone="crit" icon={<AlertTriangle className="h-3 w-3" />}>{t('clinical.allergyWarning')}: {x.warnings.map((w) => w.split('|')[1]).join(', ')}</Badge></div>}
                </div>
                {done ? (
                  <div className="text-end">
                    <Badge tone={x.administration!.status === 'ADMINISTERED' ? 'ok' : 'warn'} icon={x.administration!.status === 'ADMINISTERED' ? <CheckCircle2 className="h-3 w-3" /> : undefined}>{t(`medadmin.${x.administration!.status}` as never)}</Badge>
                    <div className="text-xs text-ink-500 mt-1 num">{x.administration!.nurse} · {tm(x.administration!.occurredAt)}</div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <Badge tone={due === 'OVERDUE' ? 'crit' : due === 'DUE' ? 'warn' : 'neutral'} icon={<Clock className="h-3 w-3" />}>{t(due === 'OVERDUE' ? 'medadmin.overdue' : due === 'DUE' ? 'medadmin.due' : 'medadmin.upcoming')}</Badge>
                    {onAdminister && <Button size="sm" onClick={() => onAdminister(x)}>{t('medadmin.record')}</Button>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function toLocalInput(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Five rights check → outcome → explicit confirmation. Nothing is recorded by opening this dialog. */
export function AdministerDialog({ dose, s, onClose }: { dose: Dose; s: Summary; onClose(): void }) {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const [checks, setChecks] = useState({ patient: false, medication: false, dose: false, route: false, time: false });
  const [status, setStatus] = useState<AdministrationStatus>('ADMINISTERED');
  const [doseGiven, setDoseGiven] = useState(dose.doseAmount);
  const [route, setRoute] = useState(dose.route);
  const [when, setWhen] = useState(toLocalInput(new Date()));
  const [reason, setReason] = useState('');
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [discrepancies, setDiscrepancies] = useState<string[]>([]);
  const allChecked = Object.values(checks).every(Boolean);
  const administered = status === 'ADMINISTERED';
  const warnCodes = dose.warnings.map((w) => w.split('|')[0]);
  const ready = administered ? allChecked && (!warnCodes.length || ack) : checks.patient && reason.trim().length >= 3;

  const submit = async () => {
    setBusy(true);
    try {
      await api().post('/medication-administrations', {
        doseId: dose.id, doseVersion: dose.version, status, occurredAt: new Date(when).toISOString(),
        doseGiven: administered ? Number(doseGiven) : undefined, routeGiven: administered ? route : undefined,
        reason: reason.trim() || undefined, checks, acknowledgedWarnings: ack ? warnCodes : [], identificationMethod: 'NONE', confirm: true,
      });
      toast.ok(t('common.success'));
      qc.invalidateQueries({ queryKey: ['patient', s.patient.id] });
      qc.invalidateQueries({ queryKey: ['worklist'] });
      onClose();
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === 'DISCREPANCY_REASON_REQUIRED') setDiscrepancies((e.body as { details?: { discrepancies: string[] } }).details?.discrepancies ?? []);
      else if (e instanceof ApiRequestError && (e.code === 'DOSE_ALREADY_RECORDED' || e.code === 'STALE_VERSION')) {
        toast.error(t('medadmin.alreadyRecorded'));
        qc.invalidateQueries({ queryKey: ['patient', s.patient.id] });
        onClose();
      } else toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const check = (k: keyof typeof checks, label: string, desc: string) => <Checkbox checked={checks[k]} onChange={(v) => setChecks({ ...checks, [k]: v })} label={label} description={desc} />;

  return (
    <Dialog open onClose={onClose} width="max-w-2xl" title={t('medadmin.verify')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={!ready} loading={busy} onClick={submit}>{t('common.confirm')} — {t(`medadmin.${status}` as never)}</Button></>}>
      <div className="grid grid-cols-2 gap-5">
        <div className="space-y-2">
          {check('patient', t('medadmin.rightPatient'), `${s.patient.firstName} ${s.patient.lastName} · ${s.patient.medicalId}`)}
          {check('medication', t('medadmin.rightDrug'), `${dose.medicationName} (${dose.activeIngredient})`)}
          {check('dose', t('medadmin.rightDose'), `${dose.doseAmount} ${dose.doseUnit}`)}
          {check('route', t('medadmin.rightRoute'), dose.route)}
          {check('time', t('medadmin.rightTime'), dt(dose.scheduledAt))}
          {!allChecked && administered && <p className="text-xs text-ink-500">{t('medadmin.confirmAll')}</p>}
        </div>
        <div className="space-y-4">
          <div className="rounded-md bg-canvas border border-ink-100 p-3"><PatientIdentityCard result={{ patient: s.patient, method: 'MEDICAL_ID', access: s.access }} /></div>
          {warnCodes.length > 0 && (
            <div className="rounded-md border border-crit-500/40 bg-crit-50/60 p-3 text-sm text-crit-700">
              <div className="font-semibold flex items-center gap-2"><AlertTriangle className="h-4 w-4" />{t('clinical.allergyWarning')}</div>
              <p className="mt-1">{dose.warnings.map((w) => w.split('|')[1]).join(', ')}</p>
              <label className="flex items-center gap-2 mt-2"><input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="accent-crit-500" />{t('clinical.acknowledge')}</label>
            </div>
          )}
          <Field label={t('medadmin.outcome')}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as AdministrationStatus)}>
              {ADMINISTRATION_STATUSES.map((st) => <option key={st} value={st}>{t(`medadmin.${st}` as never)}</option>)}
            </Select>
          </Field>
          {administered && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={`${t('clinical.dose')} (${dose.doseUnit})`}><Input type="number" step="any" value={doseGiven} onChange={(e) => setDoseGiven(e.target.value)} /></Field>
              <Field label={t('clinical.route')}><Select value={route} onChange={(e) => setRoute(e.target.value as typeof route)}>{ROUTES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
            </div>
          )}
          <Field label={t('medadmin.actualTime')}><Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></Field>
          <Field label={t('common.reason')} required={!administered || discrepancies.length > 0} error={!administered && reason.trim().length < 3 ? t('medadmin.reasonRequired') : undefined}>
            <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          {discrepancies.length > 0 && <div className="rounded-md border border-warn-500/40 bg-warn-50 p-3 text-sm text-warn-700"><b>{t('medadmin.discrepancy')}:</b> {discrepancies.join(' · ')}</div>}
        </div>
      </div>
      <p className="mt-4 text-xs text-ink-500">{t('medadmin.disclaimer')}</p>
    </Dialog>
  );
}

interface Rx { id: string; status: string; signedAt: string; prescriberName: string; items: { id: string; doseAmount: string; doseUnit: string; route: string; timesOfDay: string[]; durationDays: number; instructions: string | null; status: string; medication: { name: string; strength: string } }[] }

function Prescriptions({ patientId, action }: { patientId: string; action?: React.ReactNode }) {
  const { t, d } = useI18n();
  const q = useQuery({ queryKey: ['patient', patientId, 'prescriptions'], queryFn: () => api().get<Rx[]>(`/patients/${patientId}/prescriptions`) });
  return (
    <Card title={t('clinical.prescription')} action={action} padded={false}>
      {q.isLoading ? <Spinner /> : q.isError ? <div className="p-4"><ErrorState error={q.error} /></div> : !q.data?.length ? <EmptyState title={t('common.empty')} /> : (
        <ul className="divide-y divide-ink-100">
          {q.data.map((rx) => (
            <li key={rx.id} className="px-5 py-3">
              <div className="flex justify-between text-xs text-ink-500"><span>{rx.prescriberName} · <span className="num">{d(rx.signedAt)}</span></span><Badge tone={rx.status === 'ACTIVE' ? 'teal' : 'neutral'}>{rx.status}</Badge></div>
              <ul className="mt-1.5 space-y-1">
                {rx.items.map((i) => (
                  <li key={i.id} className="text-sm"><b>{i.medication.name} {i.medication.strength}</b> — <span className="num">{i.doseAmount} {i.doseUnit}</span>, {i.route}, <span className="num">{i.timesOfDay.join(' · ')}</span>, {i.durationDays} j{i.instructions ? ` — ${i.instructions}` : ''}</li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AdministrationHistory({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const q = useQuery({ queryKey: ['patient', patientId, 'administrations'], queryFn: () => api().get<{ id: string; status: string; occurredAt: string; recordedAt: string; doseGiven: string | null; reason: string | null; discrepancy: string | null; nurse: string; medication: string }[]>(`/patients/${patientId}/medication-administrations`) });
  if (!q.data?.length) return null;
  return (
    <Card title={`${t('medadmin.title')} — ${t('clinical.history')}`} padded={false}>
      <table className="w-full text-sm">
        <tbody className="divide-y divide-ink-100">
          {q.data.map((a) => (
            <tr key={a.id}>
              <td className="px-5 py-2.5 num text-ink-700 whitespace-nowrap">{dt(a.occurredAt)}</td>
              <td className="px-3">{a.medication}{a.doseGiven ? <span className="text-ink-500 num"> · {a.doseGiven}</span> : null}</td>
              <td className="px-3"><Badge tone={a.status === 'ADMINISTERED' ? 'ok' : 'warn'}>{t(`medadmin.${a.status}` as never)}</Badge></td>
              <td className="px-3 text-ink-700">{a.nurse}</td>
              <td className="px-3 text-xs text-ink-500">{[a.reason, a.discrepancy].filter(Boolean).join(' — ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

interface CatalogMed { id: string; name: string; activeIngredient: string; strength: string; form: string; defaultRoute: string }
interface Line { med: CatalogMed | null; doseAmount: string; doseUnit: string; route: string; times: string; durationDays: string; instructions: string }
interface Warning { code: string; kind: string; severity: string; message: string; verification?: string }

export function PrescriptionDialog({ patientId, encounterId, onClose }: { patientId: string; encounterId?: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [lines, setLines] = useState<Line[]>([{ med: null, doseAmount: '', doseUnit: 'mg', route: 'ORAL', times: '08:00, 20:00', durationDays: '7', instructions: '' }]);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [warnings, setWarnings] = useState<Warning[]>([]);
  const [ack, setAck] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const cat = useQuery({ queryKey: ['catalog', query], queryFn: () => api().get<CatalogMed[]>('/medications/catalog', { q: query }) });

  const update = (i: number, patch: Partial<Line>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pick = (m: CatalogMed) => {
    const unit = /UI/.test(m.strength) ? 'UI' : /g\b/.test(m.strength) && !/mg/.test(m.strength) ? 'g' : /mL/.test(m.strength) ? 'mL' : /dose/.test(m.strength) ? 'bouffées' : 'mg';
    update(active, { med: m, route: m.defaultRoute, doseUnit: unit, doseAmount: m.strength.replace(/[^\d.,]/g, '').replace(',', '.') });
    setWarnings([]);
  };
  const valid = lines.every((l) => l.med && Number(l.doseAmount) > 0 && /^([01]\d|2[0-3]):[0-5]\d(\s*,\s*([01]\d|2[0-3]):[0-5]\d)*$/.test(l.times.trim()) && Number(l.durationDays) >= 1);

  const sign = async () => {
    setBusy(true);
    try {
      await api().post('/prescriptions', {
        patientId, encounterId,
        items: lines.map((l) => ({ medicationId: l.med!.id, doseAmount: Number(l.doseAmount), doseUnit: l.doseUnit, route: l.route, timesOfDay: l.times.split(',').map((s) => s.trim()), durationDays: Number(l.durationDays), instructions: l.instructions || undefined })),
        acknowledgedWarnings: [...ack],
      });
      toast.ok(t('common.success'));
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === 'PRESCRIPTION_WARNINGS') setWarnings((e.body as { details?: { warnings: Warning[] } }).details?.warnings ?? []);
      else toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const unacked = warnings.filter((w) => !ack.has(w.code));
  return (
    <Dialog open onClose={onClose} width="max-w-4xl" title={t('clinical.newPrescription')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={!valid || unacked.length > 0} loading={busy} onClick={sign}>{t('clinical.sign')}</Button></>}>
      <div className="grid grid-cols-[260px_1fr] gap-5">
        <div>
          <Input placeholder={t('common.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          <ul className="mt-2 max-h-[360px] overflow-y-auto scroll-thin border border-ink-100 rounded-md divide-y divide-ink-100">
            {cat.data?.map((m) => (
              <li key={m.id}><button className="w-full text-start px-3 py-2 hover:bg-teal-50/50" onClick={() => pick(m)}><div className="text-sm font-medium">{m.name} <span className="text-ink-500 font-normal">{m.strength}</span></div><div className="text-xs text-ink-500">{m.activeIngredient} · {m.form}</div></button></li>
            ))}
          </ul>
        </div>
        <div className="space-y-3">
          {lines.map((l, i) => (
            <div key={i} onClick={() => setActive(i)} className={cx('rounded-md border p-3 space-y-3 cursor-default', i === active ? 'border-teal-400 bg-teal-50/30' : 'border-ink-200')}>
              <div className="flex justify-between items-center">
                <div className="font-medium">{l.med ? `${l.med.name} ${l.med.strength}` : <span className="text-ink-400">← {t('clinical.medication')}</span>}</div>
                {lines.length > 1 && <button onClick={() => setLines(lines.filter((_, j) => j !== i))} className="text-ink-400 hover:text-crit-700"><Trash2 className="h-4 w-4" /></button>}
              </div>
              <div className="grid grid-cols-5 gap-2">
                <Field label={t('clinical.dose')}><Input type="number" step="any" value={l.doseAmount} onChange={(e) => update(i, { doseAmount: e.target.value })} /></Field>
                <Field label={t('clinical.unit')}><Input value={l.doseUnit} onChange={(e) => update(i, { doseUnit: e.target.value })} /></Field>
                <Field label={t('clinical.route')}><Select value={l.route} onChange={(e) => update(i, { route: e.target.value })}>{ROUTES.map((r) => <option key={r}>{r}</option>)}</Select></Field>
                <Field label={t('clinical.times')} hint="HH:mm, HH:mm"><Input value={l.times} onChange={(e) => update(i, { times: e.target.value })} className="num" /></Field>
                <Field label={t('clinical.duration')}><Input type="number" min={1} max={365} value={l.durationDays} onChange={(e) => update(i, { durationDays: e.target.value })} /></Field>
              </div>
              <Field label={t('clinical.instructions')}><Input value={l.instructions} onChange={(e) => update(i, { instructions: e.target.value })} /></Field>
            </div>
          ))}
          <Button variant="ghost" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => { setLines([...lines, { med: null, doseAmount: '', doseUnit: 'mg', route: 'ORAL', times: '08:00', durationDays: '7', instructions: '' }]); setActive(lines.length); }}>{t('common.add')}</Button>
          {warnings.length > 0 && (
            <div className="rounded-md border border-crit-500/40 bg-crit-50/50 p-3 space-y-2">
              {warnings.map((w) => (
                <label key={w.code} className="flex items-start gap-2 text-sm text-crit-700">
                  <input type="checkbox" className="mt-1 accent-crit-500" checked={ack.has(w.code)} onChange={(e) => { const n = new Set(ack); if (e.target.checked) n.add(w.code); else n.delete(w.code); setAck(n); }} />
                  <span><b>{w.kind === 'ALLERGY' ? t('clinical.allergyWarning') : t('clinical.duplicateTherapy')}</b> — {w.message}<br /><span className="text-xs">{t('clinical.acknowledge')}</span></span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>
    </Dialog>
  );
}
