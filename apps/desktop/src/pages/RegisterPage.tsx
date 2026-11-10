import { displayMedicalId } from '@s7etna/shared-utilities';
import { CIN_PATTERN, MOROCCAN_PHONE } from '@s7etna/validation';
import { AlertTriangle, CheckCircle2, CreditCard, Search, UserCheck } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge, Button, Card, Checkbox, Field, Input, PageHeader, Select, toast } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Candidate { id: string; medicalId: string; firstName: string; lastName: string; dateOfBirth: string; city: string | null; phoneMasked: string | null; score: number; reasons: string[] }

const empty = { firstName: '', lastName: '', firstNameAr: '', lastNameAr: '', dateOfBirth: '', sex: 'MALE', cin: '', phone: '', email: '', addressLine: '', city: '', preferredLanguage: 'fr', ecName: '', ecRel: '', ecPhone: '', networkConsent: true };

export function RegisterPage() {
  const { t, d } = useI18n();
  const nav = useNavigate();
  const [f, setF] = useState(empty);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [confirmNone, setConfirmNone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ patientId: string; medicalId: string; activationCode: string } | null>(null);
  const set = (k: keyof typeof empty, v: string | boolean) => setF((x) => ({ ...x, [k]: v }));
  const phone = f.phone.replace(/[\s.-]/g, '');
  const errors = {
    cin: f.cin && !CIN_PATTERN.test(f.cin.toUpperCase()) ? t('register.invalidCin') : undefined,
    phone: f.phone && !MOROCCAN_PHONE.test(phone) ? '06XXXXXXXX / +2126XXXXXXXX' : undefined,
    ecPhone: f.ecPhone && !MOROCCAN_PHONE.test(f.ecPhone.replace(/[\s.-]/g, '')) ? '06XXXXXXXX' : undefined,
  };
  const step1Valid = f.firstName.trim() && f.lastName.trim() && /^\d{4}-\d{2}-\d{2}$/.test(f.dateOfBirth) && !errors.cin && !errors.phone;

  const check = async () => {
    setBusy(true);
    try {
      const r = await api().post<{ candidates: Candidate[] }>('/patients/duplicate-check', { firstName: f.firstName, lastName: f.lastName, dateOfBirth: f.dateOfBirth, cin: f.cin || undefined, phone: phone || undefined });
      setCandidates(r.candidates);
      setConfirmNone(false);
      if (!r.candidates.length) setStep(2);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const useExisting = async (c: Candidate) => {
    try {
      await api().post(`/patients/${c.id}/care-relationship`, { reason: 'Reprise du dossier existant à l\'accueil', method: 'MEDICAL_ID' });
      toast.ok(`${t('register.useExisting')} — ${displayMedicalId(c.medicalId)}`);
      nav(`/patients/${c.id}`);
    } catch (e) {
      toast.error(e);
    }
  };

  const create = async () => {
    setBusy(true);
    try {
      const r = await api().post<{ patient: { id: string; medicalId: string }; activation: { activationCode: string } }>('/patients', {
        firstName: f.firstName, lastName: f.lastName, firstNameAr: f.firstNameAr || undefined, lastNameAr: f.lastNameAr || undefined, dateOfBirth: f.dateOfBirth,
        sex: f.sex, cin: f.cin ? f.cin.toUpperCase() : undefined, phone: phone || undefined, email: f.email || undefined, addressLine: f.addressLine || undefined,
        city: f.city || undefined, preferredLanguage: f.preferredLanguage, networkConsent: f.networkConsent, confirmNoDuplicate: confirmNone || undefined,
        emergencyContact: f.ecName && f.ecPhone ? { name: f.ecName, relationship: f.ecRel || 'Proche', phone: f.ecPhone } : undefined,
      });
      setCreated({ patientId: r.patient.id, medicalId: r.patient.medicalId, activationCode: r.activation.activationCode });
      setStep(3);
    } catch (e) {
      if (e instanceof ApiRequestError && (e.code === 'POSSIBLE_DUPLICATES' || e.code === 'EXISTING_IDENTITY')) { setStep(1); check(); }
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };

  const Steps = () => (
    <ol className="flex items-center gap-3 mb-6 text-sm">
      {[t('register.step1'), t('register.step2'), t('register.step3')].map((s, i) => (
        <li key={s} className={`flex items-center gap-2 ${step === i + 1 ? 'text-teal-700 font-medium' : step > i + 1 ? 'text-ok-700' : 'text-ink-400'}`}>
          <span className={`h-6 w-6 rounded-full grid place-items-center text-xs border ${step === i + 1 ? 'border-teal-600 bg-teal-50' : step > i + 1 ? 'border-ok-500 bg-ok-50' : 'border-ink-200'}`}>{i + 1}</span>{s}
          {i < 2 && <span className="w-10 h-px bg-ink-200" />}
        </li>
      ))}
    </ol>
  );

  return (
    <>
      <PageHeader title={t('register.title')} subtitle={t('register.searchFirst')} />
      <Steps />
      {step === 1 && (
        <div className="grid grid-cols-[1fr_1fr] gap-6 items-start">
          <Card title={t('register.step1')}>
            <div className="grid grid-cols-2 gap-4">
              <Field label={t('patient.firstName')} required><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} /></Field>
              <Field label={t('patient.lastName')} required><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} /></Field>
              <Field label={t('patient.dateOfBirth')} required><Input type="date" max={new Date().toISOString().slice(0, 10)} value={f.dateOfBirth} onChange={(e) => set('dateOfBirth', e.target.value)} /></Field>
              <Field label={t('patient.cin')} error={errors.cin}><Input value={f.cin} onChange={(e) => set('cin', e.target.value.toUpperCase())} placeholder="AB123456" className="num" /></Field>
              <Field label={t('patient.phone')} error={errors.phone} className="col-span-2"><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} placeholder="06 12 34 56 78" className="num" /></Field>
            </div>
            <Button className="mt-5" icon={<Search className="h-4 w-4" />} disabled={!step1Valid} loading={busy} onClick={check}>{t('common.search')}</Button>
          </Card>
          {candidates && candidates.length > 0 && (
            <Card title={t('register.duplicates')}>
              <p className="text-sm text-ink-700 mb-3 flex gap-2"><AlertTriangle className="h-4 w-4 text-warn-500 shrink-0 mt-0.5" />{t('register.duplicatesHint')}</p>
              <ul className="space-y-2">
                {candidates.map((c) => (
                  <li key={c.id} className="rounded-md border border-ink-200 p-3">
                    <div className="flex justify-between gap-2">
                      <div>
                        <div className="font-medium">{c.firstName} {c.lastName}</div>
                        <div className="text-xs text-ink-500 num">{displayMedicalId(c.medicalId)} · {d(c.dateOfBirth)}{c.city ? ` · ${c.city}` : ''}{c.phoneMasked ? ` · ${c.phoneMasked}` : ''}</div>
                        <div className="mt-1 flex flex-wrap gap-1">{c.reasons.map((r) => <Badge key={r} tone={r === 'SAME_NATIONAL_ID' ? 'crit' : 'warn'}>{r.replace(/_/g, ' ').toLowerCase()}</Badge>)}</div>
                      </div>
                      <div className="text-end"><div className="text-xs text-ink-500">score</div><div className="num font-semibold">{Math.round(c.score * 100)}%</div></div>
                    </div>
                    <Button size="sm" variant="secondary" className="mt-2" icon={<UserCheck className="h-4 w-4" />} onClick={() => useExisting(c)}>{t('register.useExisting')}</Button>
                  </li>
                ))}
              </ul>
              {!candidates.some((c) => c.reasons.includes('SAME_NATIONAL_ID')) && (
                <div className="mt-4 space-y-3">
                  <Checkbox checked={confirmNone} onChange={setConfirmNone} label={t('register.createNew')} />
                  <Button disabled={!confirmNone} onClick={() => setStep(2)}>{t('common.next')}</Button>
                </div>
              )}
            </Card>
          )}
        </div>
      )}
      {step === 2 && (
        <Card title={t('register.step2')}>
          <div className="grid grid-cols-4 gap-4">
            <Field label={t('patient.firstName')} required><Input value={f.firstName} onChange={(e) => set('firstName', e.target.value)} /></Field>
            <Field label={t('patient.lastName')} required><Input value={f.lastName} onChange={(e) => set('lastName', e.target.value)} /></Field>
            <Field label={t('patient.firstNameAr')}><Input dir="rtl" className="font-arabic" value={f.firstNameAr} onChange={(e) => set('firstNameAr', e.target.value)} /></Field>
            <Field label={t('patient.lastNameAr')}><Input dir="rtl" className="font-arabic" value={f.lastNameAr} onChange={(e) => set('lastNameAr', e.target.value)} /></Field>
            <Field label={t('patient.sex')}><Select value={f.sex} onChange={(e) => set('sex', e.target.value)}>{['MALE', 'FEMALE', 'OTHER', 'UNKNOWN'].map((s) => <option key={s} value={s}>{t(`patient.${s}` as never)}</option>)}</Select></Field>
            <Field label={t('patient.city')}><Input value={f.city} onChange={(e) => set('city', e.target.value)} /></Field>
            <Field label={t('patient.address')} className="col-span-2"><Input value={f.addressLine} onChange={(e) => set('addressLine', e.target.value)} /></Field>
            <Field label="Email"><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label={t('patient.language')}><Select value={f.preferredLanguage} onChange={(e) => set('preferredLanguage', e.target.value)}><option value="fr">Français</option><option value="ar">العربية</option><option value="en">English</option></Select></Field>
            <div className="col-span-4 border-t border-ink-100 pt-4 grid grid-cols-3 gap-4">
              <Field label={t('patient.emergencyContact')}><Input value={f.ecName} onChange={(e) => set('ecName', e.target.value)} /></Field>
              <Field label={t('register.relationship')}><Input value={f.ecRel} onChange={(e) => set('ecRel', e.target.value)} /></Field>
              <Field label={t('patient.phone')} error={errors.ecPhone}><Input value={f.ecPhone} onChange={(e) => set('ecPhone', e.target.value)} className="num" /></Field>
            </div>
            <div className="col-span-4"><Checkbox checked={f.networkConsent} onChange={(v) => set('networkConsent', v)} label={t('patient.networkConsent')} description={t('register.consentHint')} /></div>
          </div>
          <div className="mt-5 flex gap-2"><Button variant="quiet" onClick={() => setStep(1)}>{t('common.back')}</Button><Button loading={busy} disabled={!!errors.ecPhone} onClick={create}>{t('common.submit')}</Button></div>
        </Card>
      )}
      {step === 3 && created && (
        <Card>
          <div className="text-center py-6">
            <CheckCircle2 className="h-12 w-12 text-ok-500 mx-auto" />
            <h2 className="mt-3 text-lg font-semibold">{t('register.created')}</h2>
            <div className="mt-3 inline-block rounded-lg bg-teal-50 border border-teal-200 px-6 py-3 num text-2xl font-semibold tracking-wider text-teal-800">{displayMedicalId(created.medicalId)}</div>
            <div className="mt-5 max-w-md mx-auto rounded-md border border-ink-200 p-4 text-sm text-start">
              <div className="font-medium">{t('register.activationTitle')}</div>
              <p className="text-ink-500 text-xs mt-1">{t('register.activationHint')}</p>
              <div className="mt-2 font-mono text-lg tracking-[0.25em]">{created.activationCode}</div>
            </div>
            <div className="mt-6 flex justify-center gap-2">
              <Button variant="secondary" icon={<CreditCard className="h-4 w-4" />} onClick={() => nav(`/patients/${created.patientId}`)}>{t('nfc.issue')}</Button>
              <Button onClick={() => nav(`/patients/${created.patientId}`)}>{t('identify.openRecord')}</Button>
            </div>
          </div>
        </Card>
      )}
    </>
  );
}
