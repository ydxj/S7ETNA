import type { PatientIdentity } from '@s7etna/shared-types';
import { EMERGENCY_REASONS } from '@s7etna/validation';
import { useQuery } from '@tanstack/react-query';
import { AlertOctagon, Droplet, Phone, ShieldAlert, Siren, Timer } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, Select, SeverityBadge, Textarea, toast, VerificationBadge } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { IdentifyError, IdentifyInputs, PatientIdentityCard, useIdentify } from './IdentifyPage';

interface Summary {
  patient: PatientIdentity;
  bloodType: { value: string; verification: string; note: string } | null;
  allergies: { substance: string; reaction: string | null; severity: string; verification: string }[];
  allergiesDataNote: string | null;
  conditions: { name: string; severity: string; verification: string; category: string }[];
  currentMedications: { name: string; dose: string; route: string; times: string[] }[];
  emergencyContacts: { name: string; relationship: string; phone: string }[];
  currentAdmission: { hospital: { name: string; city: string } | null; department: string; since: string } | null;
}

export function EmergencyPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const preset = params.get('patient');
  const id = useIdentify();
  const header = useQuery({ queryKey: ['patient-header', preset], enabled: !!preset, queryFn: () => api().get<{ patient: PatientIdentity }>(`/patients/${preset}`) });
  const patient = id.result?.patient ?? header.data?.patient ?? null;
  const [granted, setGranted] = useState<{ session: { id: string; expiresAt: string; reason: string }; summary: Summary } | null>(null);

  return (
    <>
      <PageHeader title={<span className="flex items-center gap-2"><Siren className="h-5 w-5 text-crit-500" />{t('emergency.title')}</span>} subtitle={t('emergency.warning')} />
      {granted ? <EmergencySummary data={granted} /> : (
        <div className="grid grid-cols-[1.15fr_1fr] gap-6 items-start">
          {patient ? <Card title={t('identify.identified')}><PatientIdentityCard result={{ patient, method: id.result?.method ?? 'MEDICAL_ID', access: id.result?.access ?? { allowed: false, level: 'NONE', basis: [], canEstablishCare: false } }} /></Card> : <IdentifyInputs onResolve={id.resolve} busy={id.busy} />}
          <div>{id.error ? <IdentifyError error={id.error} /> : patient ? <RequestForm patientId={patient.id} onGranted={setGranted} /> : <EmptyState icon={<ShieldAlert className="h-10 w-10" />} title={t('identify.subtitle')} />}</div>
        </div>
      )}
    </>
  );
}

function RequestForm({ patientId, onGranted }: { patientId: string; onGranted(v: { session: { id: string; expiresAt: string; reason: string }; summary: Summary }): void }) {
  const { t } = useI18n();
  const [reason, setReason] = useState<string>('UNCONSCIOUS_PATIENT');
  const [justification, setJustification] = useState('');
  const [pwOpen, setPwOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    try {
      const { reauthToken } = await api().post<{ reauthToken: string }>('/auth/reauth', { password });
      const r = await api().post<{ session: { id: string; expiresAt: string; reason: string }; summary: Summary }>('/emergency-access', { patientId, reason, justification }, { 'X-Reauth-Token': reauthToken });
      onGranted(r);
    } catch (e) {
      toast.error(e instanceof ApiRequestError && e.code === 'INVALID_CREDENTIALS' ? t('auth.invalid') : e);
    } finally {
      setBusy(false);
      setPassword('');
      setPwOpen(false);
    }
  };

  return (
    <Card title={t('emergency.request')} className="border-crit-500/30">
      <div className="space-y-4">
        <Field label={t('emergency.reason')} required><Select value={reason} onChange={(e) => setReason(e.target.value)}>{EMERGENCY_REASONS.map((r) => <option key={r} value={r}>{t(`emergency.${r}` as never)}</option>)}</Select></Field>
        <Field label={t('emergency.justification')} required hint="≥ 15"><Textarea rows={3} value={justification} onChange={(e) => setJustification(e.target.value)} /></Field>
        <p className="text-xs text-ink-500">{t('emergency.warning')}</p>
        <Button variant="danger" icon={<Siren className="h-4 w-4" />} disabled={justification.trim().length < 15} onClick={() => setPwOpen(true)}>{t('emergency.request')}</Button>
      </div>
      {pwOpen && (
        <Dialog open tone="crit" onClose={() => setPwOpen(false)} title={t('auth.reauth')} footer={<><Button variant="quiet" onClick={() => setPwOpen(false)}>{t('common.cancel')}</Button><Button variant="danger" loading={busy} disabled={!password} onClick={submit}>{t('common.confirm')}</Button></>}>
          <Field label={t('auth.password')}><Input type="password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && password && submit()} /></Field>
        </Dialog>
      )}
    </Card>
  );
}

function EmergencySummary({ data }: { data: { session: { expiresAt: string; reason: string }; summary: Summary } }) {
  const { t, tm, d } = useI18n();
  const s = data.summary;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between rounded-lg border border-crit-500/40 bg-crit-50/60 px-5 py-3">
        <div className="flex items-center gap-3 text-crit-700"><AlertOctagon className="h-5 w-5" /><span className="font-semibold">{t('emergency.summary')}</span><Badge tone="crit">{t(`emergency.${data.session.reason}` as never)}</Badge></div>
        <span className="flex items-center gap-1.5 text-sm text-crit-700"><Timer className="h-4 w-4" />{t('emergency.expires', { t: tm(data.session.expiresAt) })}</span>
      </div>
      <Card><PatientIdentityCard result={{ patient: s.patient, method: 'MEDICAL_ID', access: { allowed: true, level: 'EMERGENCY', basis: [], canEstablishCare: false } }} /></Card>
      <div className="grid grid-cols-3 gap-5">
        <Card title={t('patient.allergies')}>
          {s.allergies.length ? s.allergies.map((a) => (
            <div key={a.substance} className="flex justify-between gap-2 py-1.5"><div><div className="font-semibold text-crit-700">{a.substance}</div>{a.reaction && <div className="text-xs text-ink-500">{a.reaction}</div>}<VerificationBadge v={a.verification} /></div><SeverityBadge s={a.severity} /></div>
          )) : <p className="text-sm text-warn-700">{s.allergiesDataNote}</p>}
        </Card>
        <Card title={t('patient.bloodType')}>
          {s.bloodType ? <><div className="flex items-center gap-2 text-2xl font-semibold"><Droplet className="h-5 w-5 text-crit-500" />{s.bloodType.value}</div><div className="mt-1"><VerificationBadge v={s.bloodType.verification} /></div><p className="text-xs text-ink-500 mt-2">{t('patient.bloodTypeNote')}</p></> : <p className="text-sm text-ink-500">{t('common.none')}</p>}
        </Card>
        <Card title={t('patient.emergencyContact')}>
          {s.emergencyContacts.length ? s.emergencyContacts.map((c) => <div key={c.phone} className="text-sm"><div className="font-medium">{c.name} · {c.relationship}</div><div className="flex items-center gap-1.5 num mt-1"><Phone className="h-3.5 w-3.5" />{c.phone}</div></div>) : <p className="text-sm text-ink-500">{t('common.none')}</p>}
        </Card>
        <Card title={t('patient.conditions')} className="col-span-1">
          {s.conditions.length ? s.conditions.map((c) => <div key={c.name} className="py-1.5"><div className="font-medium">{c.name}</div><div className="flex gap-1 mt-0.5"><SeverityBadge s={c.severity} /><VerificationBadge v={c.verification} /></div></div>) : <p className="text-sm text-ink-500">{t('common.none')}</p>}
        </Card>
        <Card title={t('patient.medications')} className="col-span-2">
          {s.currentMedications.length ? <ul className="text-sm space-y-1">{s.currentMedications.map((m) => <li key={m.name}><b>{m.name}</b> <span className="num text-ink-500">· {m.dose} · {m.route} · {m.times.join(' · ')}</span></li>)}</ul> : <p className="text-sm text-ink-500">{t('common.none')}</p>}
          {s.currentAdmission && <p className="mt-3 text-xs text-ink-500">{t('admissions.current')}: {s.currentAdmission.hospital?.name} · {s.currentAdmission.department} · {d(s.currentAdmission.since)}</p>}
        </Card>
      </div>
      <p className="text-xs text-ink-500">{t('emergency.verifiedOnly')}</p>
    </div>
  );
}
