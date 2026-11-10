import type { IdentificationResult } from '@s7etna/shared-types';
import { ageFrom, displayMedicalId } from '@s7etna/shared-utilities';
import { isValidMedicalId, normalizeMedicalId } from '@s7etna/validation';
import { CreditCard, FlaskConical, KeyRound, Lock, Nfc, QrCode, ScanLine, ShieldCheck, Siren, Usb } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { QrCamera } from '@/components/QrCamera';
import { Badge, Button, Card, ErrorState, Field, Input, PageHeader, Tabs, Textarea, toast } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { getSimulatedCards, useNfcReader, useWedgeScanner, type SimulatedCard } from '@/lib/scanner';
import { useCan } from '@/lib/session';

type Mode = 'NFC' | 'QR' | 'MEDICAL_ID';

export function useIdentify() {
  const [result, setResult] = useState<IdentificationResult | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const resolve = async (input: { credential?: string; medicalId?: string }) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await api().post<IdentificationResult>('/patient-identity/resolve', input));
    } catch (e) {
      setResult(null);
      setError(e);
    } finally {
      setBusy(false);
    }
  };
  return { result, error, busy, resolve, reset: () => { setResult(null); setError(null); } };
}

export function IdentifyPage() {
  const { t } = useI18n();
  const id = useIdentify();
  return (
    <>
      <PageHeader title={t('identify.title')} subtitle={t('identify.subtitle')} />
      <div className="grid grid-cols-[1.15fr_1fr] gap-6 items-start">
        <IdentifyInputs onResolve={id.resolve} busy={id.busy} />
        <div>
          {id.error ? <IdentifyError error={id.error} /> : id.result ? <IdentificationCard result={id.result} onReset={id.reset} /> : <Waiting />}
        </div>
      </div>
    </>
  );
}

export function IdentifyInputs({ onResolve, busy }: { onResolve(i: { credential?: string; medicalId?: string }): void; busy: boolean }) {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>('NFC');
  const [manual, setManual] = useState('');
  const [mid, setMid] = useState('');
  const [sim, setSim] = useState<SimulatedCard[]>([]);
  const [tapping, setTapping] = useState<string | null>(null);

  const reader = useNfcReader((c) => onResolve({ credential: c }), () => toast.info(t('identify.notFound')));
  useWedgeScanner((p) => onResolve({ credential: p }));
  useEffect(() => { getSimulatedCards().then(setSim); }, []);

  const midValid = isValidMedicalId(normalizeMedicalId(mid));
  const submitMid = (e: FormEvent) => {
    e.preventDefault();
    if (midValid) onResolve({ medicalId: normalizeMedicalId(mid) });
  };

  const tap = async (c: SimulatedCard) => {
    setTapping(c.serial);
    await new Promise((r) => setTimeout(r, 450)); // emulate the RF read
    setTapping(null);
    onResolve({ credential: c.payload });
  };

  return (
    <Card padded={false}>
      <div className="px-5 pt-2">
        <Tabs<Mode> value={mode} onChange={setMode} items={[
          { value: 'NFC', label: <span className="flex items-center gap-2"><Nfc className="h-4 w-4" />{t('identify.nfc')}</span> },
          { value: 'QR', label: <span className="flex items-center gap-2"><QrCode className="h-4 w-4" />{t('identify.qr')}</span> },
          { value: 'MEDICAL_ID', label: <span className="flex items-center gap-2"><KeyRound className="h-4 w-4" />{t('identify.medicalId')}</span> },
        ]} />
      </div>
      <div className="p-5">
        {mode === 'NFC' && (
          <div className="space-y-5">
            <div className="rounded-lg border border-dashed border-teal-300 bg-teal-50/40 py-10 grid place-items-center text-center">
              <div className={`h-20 w-20 rounded-full grid place-items-center ${busy ? 'bg-teal-100 animate-pulse' : 'bg-white border border-teal-200'}`}><Nfc className="h-9 w-9 text-teal-600" /></div>
              <p className="mt-4 font-medium">{t('identify.tapCard')}</p>
              <p className="text-xs text-ink-500 mt-1 flex items-center gap-1.5">
                <Usb className="h-3.5 w-3.5" />
                {t('identify.readerStatus')}: {reader?.readers.length ? reader.readers.join(', ') : t('identify.readerNone')}
              </p>
              <p className="text-xs text-ink-400 mt-1">{t('identify.usbScanner')}</p>
            </div>

            <div className="rounded-lg border border-warn-500/30 bg-warn-50/60 p-4">
              <div className="flex items-center gap-2 text-[13px] font-semibold text-warn-700"><FlaskConical className="h-4 w-4" />{t('identify.simulation')}</div>
              {sim.length ? (
                <ul className="mt-3 space-y-2">
                  {sim.map((c) => (
                    <li key={c.serial} className="flex items-center justify-between rounded-md bg-surface border border-ink-100 px-3 py-2">
                      <span className="flex items-center gap-3"><CreditCard className="h-4 w-4 text-ink-400" /><span><span className="block text-sm font-medium">{c.label}</span><span className="block text-xs text-ink-500 num">{c.serial}</span></span></span>
                      <Button size="sm" variant="secondary" loading={tapping === c.serial} onClick={() => tap(c)}>{t('identify.simulate')}</Button>
                    </li>
                  ))}
                </ul>
              ) : <p className="text-xs text-warn-700/80 mt-2">{t('nfc.noCard')}</p>}
              <div className="flex gap-2 mt-3">
                <Input placeholder="s7n:1:…" value={manual} onChange={(e) => setManual(e.target.value)} className="font-mono text-xs" />
                <Button variant="secondary" disabled={!manual.trim()} onClick={() => onResolve({ credential: manual.trim() })}>{t('common.submit')}</Button>
              </div>
            </div>
          </div>
        )}
        {mode === 'QR' && (
          <div className="space-y-3">
            <QrCamera active={mode === 'QR'} onScan={(p) => onResolve({ credential: p })} />
            <p className="text-sm text-ink-500 flex items-center gap-2"><ScanLine className="h-4 w-4" />{t('identify.scanQr')}</p>
            <p className="text-xs text-ink-400">{t('identify.usbScanner')}</p>
          </div>
        )}
        {mode === 'MEDICAL_ID' && (
          <form onSubmit={submitMid} className="space-y-4">
            <Field label={t('identify.enterId')} hint="S7-MA-XXXXXXXX" error={mid.length > 13 && !midValid ? t('identify.invalidMedicalId') : undefined}>
              <Input autoFocus value={mid} onChange={(e) => setMid(e.target.value.toUpperCase())} className="font-mono tracking-wider text-base h-11" placeholder="S7-MA-" />
            </Field>
            <Button type="submit" disabled={!midValid} loading={busy}>{t('common.search')}</Button>
          </form>
        )}
      </div>
    </Card>
  );
}

function Waiting() {
  const { t } = useI18n();
  return (
    <div className="rounded-lg border border-ink-100 bg-surface/60 py-16 px-8 text-center">
      <ShieldCheck className="h-10 w-10 text-ink-200 mx-auto" />
      <p className="mt-4 text-sm text-ink-500 max-w-xs mx-auto">{t('identify.waitingHint')}</p>
    </div>
  );
}

export function IdentifyError({ error }: { error: unknown }) {
  const { t } = useI18n();
  if (error instanceof ApiRequestError && error.status === 404) {
    return <div className="rounded-lg border border-crit-50 bg-crit-50/60 px-5 py-4 text-crit-700 text-sm font-medium">{t('identify.notFound')}</div>;
  }
  return <ErrorState error={error} />;
}

export function PatientIdentityCard({ result }: { result: IdentificationResult }) {
  const { t, d } = useI18n();
  const p = result.patient;
  return (
    <div className="flex items-start gap-4">
      <div className="h-14 w-14 rounded-lg bg-teal-600 text-white grid place-items-center text-lg font-semibold">{p.photoInitials}</div>
      <div className="min-w-0">
        <div className="text-[18px] font-semibold">{p.firstName} {p.lastName}</div>
        {p.lastNameAr && <div className="font-arabic text-ink-500" dir="rtl">{p.firstNameAr} {p.lastNameAr}</div>}
        <div className="mt-1 text-sm text-ink-700 num">{displayMedicalId(p.medicalId)}</div>
        <div className="text-xs text-ink-500 mt-0.5">{t(`patient.${p.sex}` as never)} · {d(p.dateOfBirth)} · {t('patient.age', { n: ageFrom(p.dateOfBirth) })}{p.city ? ` · ${p.city}` : ''}</div>
      </div>
    </div>
  );
}

export function IdentificationCard({ result, onReset }: { result: IdentificationResult; onReset(): void }) {
  const { t } = useI18n();
  const nav = useNavigate();
  const canEmergency = useCan('emergency.access');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const levelTone = result.access.level === 'CLINICAL' ? 'ok' : result.access.level === 'NONE' ? 'neutral' : 'blue';

  const establish = async () => {
    setBusy(true);
    try {
      await api().post(`/patients/${result.patient.id}/care-relationship`, { reason, method: result.method });
      nav(`/patients/${result.patient.id}`);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title={t('identify.identified')} action={<Badge tone="teal">{result.method}</Badge>}>
      <PatientIdentityCard result={result} />
      <div className="mt-5 flex items-center gap-2 text-sm">
        <span className="text-ink-500">{t('patient.accessLevel')}:</span>
        <Badge tone={levelTone}>{result.access.level}</Badge>
        {result.access.basis.map((b) => <Badge key={b}>{b.replace(/_/g, ' ').toLowerCase()}</Badge>)}
      </div>
      {result.access.allowed ? (
        <div className="mt-5 flex gap-2">
          <Button onClick={() => nav(`/patients/${result.patient.id}`)}>{t('identify.openRecord')}</Button>
          <Button variant="quiet" onClick={onReset}>{t('common.close')}</Button>
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          <div className="flex items-start gap-2 rounded-md bg-ink-100/50 px-3 py-2.5 text-sm text-ink-700"><Lock className="h-4 w-4 mt-0.5" />{t('identify.noAccess')}</div>
          {result.access.canEstablishCare && (
            <>
              <Field label={t('identify.establishReason')} required><Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} /></Field>
              <div className="flex flex-wrap gap-2">
                <Button disabled={reason.trim().length < 3} loading={busy} onClick={establish}>{t('identify.establishCare')}</Button>
                {canEmergency && <Button variant="danger" icon={<Siren className="h-4 w-4" />} onClick={() => nav(`/emergency?patient=${result.patient.id}`)}>{t('emergency.title')}</Button>}
              </div>
            </>
          )}
        </div>
      )}
    </Card>
  );
}
