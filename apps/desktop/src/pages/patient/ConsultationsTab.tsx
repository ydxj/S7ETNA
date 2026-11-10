import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardPlus, FilePlus2, FlaskConical, PencilLine, Stethoscope } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Input, Select, Spinner, Textarea, toast } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan, useSession } from '@/lib/session';
import { PrescriptionDialog } from './MedicationTab';

interface Encounter {
  id: string; type: string; status: string; chiefComplaint: string; findings: string | null; treatmentPlan: string | null; followUp: string | null;
  dietaryInstructions: string | null; startedAt: string; completedAt: string | null; practitionerId: string; practitionerName: string; version: number;
  hospital: { name: string; city: string } | null; diagnoses: { id: string; code: string | null; description: string; status: string }[];
}

export function ConsultationsTab({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const me = useSession((s) => s.user!.id);
  const canCreate = useCan('encounter.create');
  const [startOpen, setStartOpen] = useState(false);
  const q = useQuery({ queryKey: ['patient', patientId, 'consultations'], queryFn: () => api().get<Encounter[]>(`/patients/${patientId}/consultations`) });
  const mine = q.data?.find((e) => e.status === 'IN_PROGRESS' && e.practitionerId === me && e.type !== 'INPATIENT');

  return (
    <div className="space-y-5">
      {mine ? <ConsultationEditor enc={mine} patientId={patientId} /> : canCreate && (
        <div className="flex justify-end"><Button icon={<Stethoscope className="h-4 w-4" />} onClick={() => setStartOpen(true)}>{t('clinical.newConsultation')}</Button></div>
      )}
      <Card title={t('patient.consultations')} padded={false}>
        {q.isLoading ? <Spinner /> : q.isError ? <div className="p-4"><ErrorState error={q.error} /></div> : !q.data?.length ? <EmptyState icon={<Stethoscope className="h-8 w-8" />} title={t('common.empty')} /> : (
          <ul className="divide-y divide-ink-100">
            {q.data.map((e) => (
              <li key={e.id} className="px-5 py-4">
                <div className="flex justify-between gap-3">
                  <div>
                    <div className="font-medium">{e.chiefComplaint}</div>
                    <div className="text-xs text-ink-500 mt-0.5">{e.practitionerName} · {e.hospital ? `${e.hospital.name}, ${e.hospital.city}` : ''} · <span className="num">{dt(e.startedAt)}</span></div>
                  </div>
                  <div className="flex gap-1.5 items-start"><Badge>{e.type}</Badge><Badge tone={e.status === 'COMPLETED' ? 'ok' : 'teal'}>{e.status === 'COMPLETED' ? t('clinical.completed') : t('clinical.inProgress')}</Badge></div>
                </div>
                {(e.findings || e.treatmentPlan) && <div className="mt-2 text-sm text-ink-700 space-y-0.5">{e.findings && <p><span className="text-ink-500">{t('clinical.findings')}:</span> {e.findings}</p>}{e.treatmentPlan && <p><span className="text-ink-500">{t('clinical.plan')}:</span> {e.treatmentPlan}</p>}</div>}
                {e.diagnoses.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{e.diagnoses.map((dx) => <Badge key={dx.id} tone={dx.status === 'ACTIVE' ? 'blue' : 'neutral'}>{dx.code ? `${dx.code} · ` : ''}{dx.description}{dx.status !== 'ACTIVE' ? ` (${dx.status})` : ''}</Badge>)}</div>}
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Diagnoses patientId={patientId} />
      {startOpen && <StartDialog patientId={patientId} onClose={() => setStartOpen(false)} />}
    </div>
  );
}

function StartDialog({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [cc, setCc] = useState('');
  const [type, setType] = useState('CONSULTATION');
  const [busy, setBusy] = useState(false);
  const start = async () => {
    setBusy(true);
    try {
      await api().post('/consultations', { patientId, chiefComplaint: cc, type });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('clinical.newConsultation')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={cc.trim().length < 2} onClick={start}>{t('common.confirm')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('clinical.chiefComplaint')} required><Textarea autoFocus value={cc} onChange={(e) => setCc(e.target.value)} rows={2} /></Field>
        <Field label={t('common.type')}><Select value={type} onChange={(e) => setType(e.target.value)}>{['CONSULTATION', 'FOLLOW_UP', 'EMERGENCY'].map((x) => <option key={x}>{x}</option>)}</Select></Field>
      </div>
    </Dialog>
  );
}

function ConsultationEditor({ enc, patientId }: { enc: Encounter; patientId: string }) {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ findings: enc.findings ?? '', treatmentPlan: enc.treatmentPlan ?? '', followUp: enc.followUp ?? '', dietaryInstructions: enc.dietaryInstructions ?? '' });
  const [version, setVersion] = useState(enc.version);
  const [saving, setSaving] = useState(false);
  const [dx, setDx] = useState(false);
  const [rx, setRx] = useState(false);
  const [lab, setLab] = useState(false);
  const dirty = f.findings !== (enc.findings ?? '') || f.treatmentPlan !== (enc.treatmentPlan ?? '') || f.followUp !== (enc.followUp ?? '') || f.dietaryInstructions !== (enc.dietaryInstructions ?? '');

  // Changes made from another device (e.g. the doctor's phone) arrive via realtime refetch.
  useEffect(() => {
    if (!dirty) {
      setF({ findings: enc.findings ?? '', treatmentPlan: enc.treatmentPlan ?? '', followUp: enc.followUp ?? '', dietaryInstructions: enc.dietaryInstructions ?? '' });
      setVersion(enc.version);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enc.version]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await api().patch<Encounter>(`/consultations/${enc.id}`, { version, ...f });
      setVersion(r.version);
      qc.invalidateQueries({ queryKey: ['patient', patientId, 'consultations'] });
      toast.ok(t('common.success'));
    } catch (e) {
      if (e instanceof ApiRequestError && e.code === 'STALE_VERSION') {
        toast.error(e);
        qc.invalidateQueries({ queryKey: ['patient', patientId, 'consultations'] });
      } else toast.error(e);
    } finally {
      setSaving(false);
    }
  };
  const complete = async () => {
    if (dirty) await save();
    try {
      await api().post(`/consultations/${enc.id}/complete`);
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      toast.ok(t('clinical.completed'));
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Card title={<span className="flex items-center gap-2 normal-case tracking-normal text-[14px] text-ink-900"><PencilLine className="h-4 w-4 text-teal-600" />{enc.chiefComplaint} <span className="text-xs text-ink-500 font-normal num">· {dt(enc.startedAt)}</span></span>}
      action={<div className="flex gap-2">
        <Button size="sm" variant="secondary" icon={<ClipboardPlus className="h-4 w-4" />} onClick={() => setDx(true)}>{t('clinical.addDiagnosis')}</Button>
        <Button size="sm" variant="secondary" icon={<FilePlus2 className="h-4 w-4" />} onClick={() => setRx(true)}>{t('clinical.prescription')}</Button>
        <Button size="sm" variant="secondary" icon={<FlaskConical className="h-4 w-4" />} onClick={() => setLab(true)}>{t('clinical.labRequest')}</Button>
      </div>}>
      <div className="grid grid-cols-2 gap-4">
        <Field label={t('clinical.findings')}><Textarea rows={4} value={f.findings} onChange={(e) => setF({ ...f, findings: e.target.value })} /></Field>
        <Field label={t('clinical.plan')}><Textarea rows={4} value={f.treatmentPlan} onChange={(e) => setF({ ...f, treatmentPlan: e.target.value })} /></Field>
        <Field label={t('clinical.followUp')}><Textarea rows={2} value={f.followUp} onChange={(e) => setF({ ...f, followUp: e.target.value })} /></Field>
        <Field label={t('clinical.dietary')} hint={t('clinical.dietaryHint')}><Textarea rows={2} value={f.dietaryInstructions} onChange={(e) => setF({ ...f, dietaryInstructions: e.target.value })} /></Field>
      </div>
      {enc.diagnoses.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{enc.diagnoses.map((d) => <Badge key={d.id} tone="blue">{d.code ? `${d.code} · ` : ''}{d.description}</Badge>)}</div>}
      <div className="mt-4 flex justify-end gap-2">
        <Button variant="secondary" disabled={!dirty} loading={saving} onClick={save}>{t('common.save')}</Button>
        <Button icon={<CheckCircle2 className="h-4 w-4" />} onClick={complete}>{t('clinical.complete')}</Button>
      </div>
      {dx && <DiagnosisDialog patientId={patientId} encounterId={enc.id} onClose={() => setDx(false)} />}
      {rx && <PrescriptionDialog patientId={patientId} encounterId={enc.id} onClose={() => setRx(false)} />}
      {lab && <LabRequestDialog patientId={patientId} encounterId={enc.id} onClose={() => setLab(false)} />}
    </Card>
  );
}

function DiagnosisDialog({ patientId, encounterId, onClose }: { patientId: string; encounterId?: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [code, setCode] = useState('');
  const [desc, setDesc] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/diagnoses', { patientId, encounterId, code: code || undefined, description: desc });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('clinical.addDiagnosis')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={desc.trim().length < 2} onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-[140px_1fr] gap-3">
        <Field label={t('clinical.code')}><Input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="I10" className="num" /></Field>
        <Field label={t('clinical.description')} required><Input autoFocus value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

export function LabRequestDialog({ patientId, encounterId, onClose }: { patientId: string; encounterId?: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const tests = useQuery({ queryKey: ['lab-tests'], queryFn: () => api().get<{ code: string; name: string; unit: string | null }[]>('/laboratory/tests') });
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [priority, setPriority] = useState('ROUTINE');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/laboratory/orders', { patientId, encounterId, testCodes: [...sel], priority, clinicalInfo: info || undefined });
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
    <Dialog open onClose={onClose} title={t('clinical.labRequest')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!sel.size} onClick={save}>{t('common.submit')}</Button></>}>
      <div className="grid grid-cols-2 gap-2">
        {tests.data?.map((x) => (
          <label key={x.code} className="flex items-center gap-2 rounded-md border border-ink-200 px-3 py-2 text-sm cursor-pointer hover:border-teal-300">
            <input type="checkbox" className="accent-teal-600" checked={sel.has(x.code)} onChange={(e) => { const n = new Set(sel); if (e.target.checked) n.add(x.code); else n.delete(x.code); setSel(n); }} />
            {x.name} <span className="text-xs text-ink-400 num">{x.code}</span>
          </label>
        ))}
      </div>
      <div className="grid grid-cols-[160px_1fr] gap-3 mt-4">
        <Field label={t('lab.priority')}><Select value={priority} onChange={(e) => setPriority(e.target.value)}><option value="ROUTINE">{t('lab.ROUTINE')}</option><option value="URGENT">{t('lab.URGENT')}</option></Select></Field>
        <Field label={t('common.notes')}><Input value={info} onChange={(e) => setInfo(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function Diagnoses({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const canAmend = useCan('diagnosis.create');
  const q = useQuery({ queryKey: ['patient', patientId, 'diagnoses'], queryFn: () => api().get<{ id: string; code: string | null; description: string; status: string; recordedAt: string; authorName: string | null; amendReason: string | null }[]>(`/patients/${patientId}/diagnoses`) });
  const [amend, setAmend] = useState<{ id: string; description: string } | null>(null);
  const [reason, setReason] = useState('');
  const [desc, setDesc] = useState('');
  const [action, setAction] = useState<'AMEND' | 'ENTERED_IN_ERROR' | 'RESOLVE'>('AMEND');
  const submit = async () => {
    try {
      await api().post(`/records/diagnosis/${amend!.id}/amend`, { action, reason, changes: action === 'AMEND' ? { description: desc } : undefined });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      setAmend(null);
    } catch (e) {
      toast.error(e instanceof ApiRequestError ? e : e);
    }
  };
  if (!q.data?.length) return null;
  return (
    <Card title={t('patient.diagnoses')} padded={false}>
      <ul className="divide-y divide-ink-100">
        {q.data.map((d) => (
          <li key={d.id} className="flex items-center justify-between px-5 py-3">
            <div className={d.status !== 'ACTIVE' ? 'opacity-60' : ''}>
              <div className="font-medium">{d.code && <span className="num text-ink-500 me-2">{d.code}</span>}{d.status === 'ENTERED_IN_ERROR' ? <s>{d.description}</s> : d.description}</div>
              <div className="text-xs text-ink-500">{d.authorName} · <span className="num">{dt(d.recordedAt)}</span>{d.amendReason ? ` · ${t('clinical.amendReason')}: ${d.amendReason}` : ''}</div>
            </div>
            <div className="flex items-center gap-2">
              {d.status !== 'ACTIVE' && <Badge>{d.status === 'AMENDED' ? t('clinical.amended') : d.status === 'ENTERED_IN_ERROR' ? t('clinical.enteredInError') : d.status}</Badge>}
              {canAmend && d.status === 'ACTIVE' && <Button size="sm" variant="quiet" onClick={() => { setAmend(d); setDesc(d.description); setReason(''); setAction('AMEND'); }}>{t('clinical.amend')}</Button>}
            </div>
          </li>
        ))}
      </ul>
      {amend && (
        <Dialog open onClose={() => setAmend(null)} title={t('clinical.amend')} footer={<><Button variant="quiet" onClick={() => setAmend(null)}>{t('common.cancel')}</Button><Button disabled={reason.trim().length < 3} onClick={submit}>{t('common.confirm')}</Button></>}>
          <div className="space-y-4">
            <Field label={t('common.status')}><Select value={action} onChange={(e) => setAction(e.target.value as typeof action)}><option value="AMEND">{t('clinical.amend')}</option><option value="RESOLVE">RESOLVED</option><option value="ENTERED_IN_ERROR">{t('clinical.enteredInError')}</option></Select></Field>
            {action === 'AMEND' && <Field label={t('clinical.description')}><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></Field>}
            <Field label={t('clinical.amendReason')} required><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
            <p className="text-xs text-ink-500">{t('clinical.originalKept')}</p>
          </div>
        </Dialog>
      )}
    </Card>
  );
}
