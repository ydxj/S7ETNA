import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, CalendarPlus, CreditCard, FlaskConical, Inbox, RefreshCw, ShieldOff } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, Checkbox, Dialog, EmptyState, Field, Input, KeyValue, Select, Textarea, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { addSimulatedCard } from '@/lib/scanner';
import { useCan } from '@/lib/session';
import type { Summary } from '@/lib/types';

interface Card_ { id: string; serial: string; status: string; issuedAt: string; activatedAt: string | null; revokedAt: string | null; revokeReason: string | null; lastUsedAt: string | null; simulated: boolean }
interface CardRequest { id: string; reason: string; note: string | null; status: string; createdAt: string }

export function AdminTab({ s }: { s: Summary }) {
  const { t, dt } = useI18n();
  const canIssue = useCan('nfc.issue');
  const canAdmit = useCan('admission.manage');
  const canBook = useCan('appointment.manage');
  const [admit, setAdmit] = useState(false);
  const [book, setBook] = useState(false);
  const dem = s.demographics;
  return (
    <div className="grid grid-cols-2 gap-5">
      <Card title={t('patient.overview')} action={<div className="flex gap-2">
        {canBook && <Button size="sm" variant="secondary" icon={<CalendarPlus className="h-4 w-4" />} onClick={() => setBook(true)}>{t('appointments.book')}</Button>}
        {canAdmit && !s.activeAdmission && <Button size="sm" icon={<BedDouble className="h-4 w-4" />} onClick={() => setAdmit(true)}>{t('admissions.admit')}</Button>}
      </div>}>
        <KeyValue items={[
          [t('patient.phone'), <span className="num">{dem.phone}</span>],
          ['Email', dem.email],
          [t('patient.address'), [dem.addressLine, dem.city].filter(Boolean).join(', ')],
          [t('patient.language'), dem.preferredLanguage.toUpperCase()],
          [t('patient.cin'), dem.identifiers.map((i) => <span key={i.system} className="num">{i.masked}</span>)],
          [t('patient.emergencyContact'), dem.emergencyContacts.map((c) => <span key={c.id}>{c.name} ({c.relationship}) <span className="num">{c.phone}</span></span>)],
          [t('admissions.current'), s.activeAdmission ? `${s.activeAdmission.department} · ${s.activeAdmission.bed ?? ''} · ${dt(s.activeAdmission.admittedAt)}` : t('common.none')],
        ]} />
      </Card>
      {canIssue ? <NfcCards patientId={s.patient.id} label={`${s.patient.firstName} ${s.patient.lastName}`} /> : <Card title={t('nfc.cards')}><EmptyState title={t('common.permissionDenied')} /></Card>}
      {admit && <AdmitDialog patientId={s.patient.id} onClose={() => setAdmit(false)} />}
      {book && <BookDialog patientId={s.patient.id} onClose={() => setBook(false)} />}
    </div>
  );
}

function NfcCards({ patientId, label }: { patientId: string; label: string }) {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['patient', patientId, 'cards'], queryFn: () => api().get<Card_[]>(`/nfc/patients/${patientId}/cards`) });
  const requests = useQuery({ queryKey: ['patient', patientId, 'card-requests'], queryFn: () => api().get<CardRequest[]>(`/nfc/patients/${patientId}/requests`) });
  const [issued, setIssued] = useState<{ serial: string; payload: string; pending: boolean } | null>(null);
  const [requireActivation, setRequireActivation] = useState(true);
  const [revoke, setRevoke] = useState<Card_ | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const active = q.data?.find((c) => c.status === 'ACTIVE');

  const issue = async (replaceId?: string) => {
    setBusy(true);
    try {
      const r = await api().post<{ card: Card_; ndefPayload: string }>(replaceId ? `/nfc/cards/${replaceId}/replace` : '/nfc/cards', replaceId ? { simulated: true, requireActivation } : { patientId, simulated: true, requireActivation });
      await addSimulatedCard({ serial: r.card.serial, payload: r.ndefPayload, label, issuedAt: new Date().toISOString() });
      setIssued({ serial: r.card.serial, payload: r.ndefPayload, pending: r.card.status === 'PENDING' });
      qc.invalidateQueries({ queryKey: ['patient', patientId, 'cards'] });
      qc.invalidateQueries({ queryKey: ['patient', patientId, 'card-requests'] });
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const doRevoke = async () => {
    try {
      await api().post(`/nfc/cards/${revoke!.id}/revoke`, { reason });
      qc.invalidateQueries({ queryKey: ['patient', patientId, 'cards'] });
      setRevoke(null);
      toast.ok(t('nfc.REVOKED'));
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Card title={t('nfc.cards')} action={!active && <Button size="sm" icon={<CreditCard className="h-4 w-4" />} loading={busy} onClick={() => issue()}>{t('nfc.issue')}</Button>}>
      {requests.data?.filter((r) => r.status === 'OPEN').map((r) => (
        <div key={r.id} className="mb-3 flex items-start gap-2.5 rounded-md border border-warn-500/40 bg-warn-50 px-3 py-2.5 text-sm">
          <Inbox className="h-4 w-4 text-warn-700 mt-0.5 shrink-0" />
          <span><span className="block font-medium text-warn-700">{t('nfcx.openRequest')} — {t(`nfcx.reason.${r.reason}` as never)}</span><span className="block text-xs text-ink-500 num">{t('nfcx.requestedOn', { date: dt(r.createdAt) })}{r.note ? ` · ${r.note}` : ''}</span></span>
        </div>
      ))}
      <div className="mb-3"><Checkbox checked={requireActivation} onChange={setRequireActivation} label={t('nfcx.requireActivation')} description={t('nfcx.requireActivationHint')} /></div>
      {!q.data?.length ? <EmptyState icon={<CreditCard className="h-8 w-8" />} title={t('nfc.noCard')} /> : (
        <ul className="space-y-2">
          {q.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-md border border-ink-100 px-3 py-2.5">
              <div>
                <div className="flex flex-wrap items-center gap-2 font-medium num whitespace-nowrap">{c.serial} {c.simulated && <Badge tone="warn" icon={<FlaskConical className="h-3 w-3" />}>{t('common.simulated')}</Badge>}</div>
                <div className="text-xs text-ink-500 num">{dt(c.issuedAt)}{c.lastUsedAt ? ` · ${dt(c.lastUsedAt)}` : ''}{c.revokeReason ? ` · ${c.revokeReason}` : ''}</div>
                {c.status === 'PENDING' && <div className="text-xs text-warn-700 mt-0.5">{t('nfcx.pendingActivation')}</div>}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={c.status === 'ACTIVE' ? 'ok' : c.status === 'PENDING' ? 'warn' : 'neutral'}>{t(`nfc.${c.status}` as never)}</Badge>
                {c.status === 'ACTIVE' && <>
                  <Button size="sm" variant="quiet" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={() => issue(c.id)}>{t('nfc.replace')}</Button>
                  <Button size="sm" variant="quiet" icon={<ShieldOff className="h-3.5 w-3.5" />} onClick={() => { setRevoke(c); setReason(''); }}>{t('nfc.revoke')}</Button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {issued && (
        <Dialog open onClose={() => setIssued(null)} title={t('nfc.issued')} footer={<Button onClick={() => setIssued(null)}>{t('common.close')}</Button>}>
          <p className="text-sm text-ink-700">{t('nfc.writeHint')}</p>
          {issued.pending && <p className="mt-2 text-sm text-warn-700">{t('nfcx.pendingActivation')} — {t('nfcx.requireActivationHint')}</p>}
          <div className="mt-3 rounded-md bg-ink-900 text-teal-100 font-mono text-xs p-3 break-all">{issued.payload}</div>
          <p className="mt-3 text-xs text-warn-700 flex items-center gap-1.5"><FlaskConical className="h-3.5 w-3.5" />{t('identify.simulation')} — {issued.serial}</p>
        </Dialog>
      )}
      {revoke && (
        <Dialog open tone="crit" onClose={() => setRevoke(null)} title={`${t('nfc.revoke')} ${revoke.serial}`} footer={<><Button variant="quiet" onClick={() => setRevoke(null)}>{t('common.cancel')}</Button><Button variant="danger" disabled={reason.trim().length < 3} onClick={doRevoke}>{t('nfc.revoke')}</Button></>}>
          <p className="text-sm">{t('nfc.revokeConfirm')}</p>
          <Field label={t('common.reason')} className="mt-3" required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </Dialog>
      )}
    </Card>
  );
}

export function AdmitDialog({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api().get<{ id: string; name: string; available: number }[]>('/departments') });
  const docs = useQuery({ queryKey: ['practitioners'], queryFn: () => api().get<{ id: string; displayName: string; specialty: string | null }[]>('/practitioners') });
  const [dep, setDep] = useState('');
  const beds = useQuery({ queryKey: ['beds', dep], enabled: !!dep, queryFn: () => api().get<{ number: string; beds: { id: string; label: string; status: string }[] }[]>('/beds', { departmentId: dep }) });
  const [bed, setBed] = useState('');
  const [doc, setDoc] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const free = (beds.data ?? []).flatMap((r) => r.beds.filter((b) => b.status === 'AVAILABLE').map((b) => ({ id: b.id, label: `${r.number}-${b.label}` })));
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/admissions', { patientId, departmentId: dep, bedId: bed, attendingId: doc, reason });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      qc.invalidateQueries({ queryKey: ['admissions'] });
      toast.ok(t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('admissions.admit')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!dep || !bed || !doc || reason.trim().length < 3} onClick={save}>{t('admissions.admit')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('admissions.department')} required><Select value={dep} onChange={(e) => { setDep(e.target.value); setBed(''); }}><option value="">—</option>{deps.data?.map((d) => <option key={d.id} value={d.id}>{d.name} ({d.available})</option>)}</Select></Field>
        <Field label={t('admissions.bed')} required><Select value={bed} onChange={(e) => setBed(e.target.value)} disabled={!dep}><option value="">—</option>{free.map((b) => <option key={b.id} value={b.id}>{b.label}</option>)}</Select></Field>
        <Field label={t('admissions.attending')} required><Select value={doc} onChange={(e) => setDoc(e.target.value)}><option value="">—</option>{docs.data?.map((d) => <option key={d.id} value={d.id}>{d.displayName}{d.specialty ? ` — ${d.specialty}` : ''}</option>)}</Select></Field>
        <Field label={t('admissions.reason')} required><Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function BookDialog({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const { t, tm } = useI18n();
  const qc = useQueryClient();
  const docs = useQuery({ queryKey: ['practitioners'], queryFn: () => api().get<{ id: string; displayName: string; specialty: string | null }[]>('/practitioners') });
  const [doc, setDoc] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const slots = useQuery({ queryKey: ['slots', doc, date], enabled: !!doc, queryFn: () => api().get<string[]>('/appointments/slots', { practitionerId: doc, date }) });
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/appointments', { patientId, practitionerId: doc, startsAt: slot, reason });
      qc.invalidateQueries({ queryKey: ['appointments'] });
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
    <Dialog open onClose={onClose} title={t('appointments.book')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!slot || reason.trim().length < 2} onClick={save}>{t('common.confirm')}</Button></>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('appointments.practitioner')}><Select value={doc} onChange={(e) => { setDoc(e.target.value); setSlot(''); }}><option value="">—</option>{docs.data?.map((d) => <option key={d.id} value={d.id}>{d.displayName}</option>)}</Select></Field>
          <Field label={t('common.date')}><Input type="date" value={date} onChange={(e) => { setDate(e.target.value); setSlot(''); }} /></Field>
        </div>
        {doc && <div className="flex flex-wrap gap-1.5">{slots.data?.length ? slots.data.map((s) => <button key={s} onClick={() => setSlot(s)} className={`num rounded-md border px-2.5 py-1 text-sm ${slot === s ? 'border-teal-500 bg-teal-50 text-teal-800' : 'border-ink-200 hover:border-teal-300'}`}>{tm(s)}</button>) : <span className="text-sm text-ink-500">{t('appointments.none')}</span>}</div>}
        <Field label={t('common.reason')} required><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}
