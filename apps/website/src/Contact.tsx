import { CheckCircle2, Loader2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Section } from './Layout';

const API = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:4000/api/v1';
const ROLES: [string, string][] = [
  ['ETABLISSEMENT', 'Établissement de santé'],
  ['PROFESSIONNEL', 'Professionnel de santé'],
  ['INSTITUTION', 'Institution publique'],
  ['PARTENAIRE_TECHNIQUE', 'Partenaire technique'],
  ['AUTRE', 'Autre'],
];

type Errors = Partial<Record<'name' | 'email' | 'role' | 'message', string>>;

function validate(f: Record<string, string>): Errors {
  const e: Errors = {};
  if (f.name!.trim().length < 2) e.name = 'Indiquez votre nom.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email!.trim())) e.email = 'Adresse e-mail invalide.';
  if (!f.role) e.role = 'Choisissez une option.';
  if (f.message!.trim().length < 10) e.message = 'Votre message doit contenir au moins 10 caractères.';
  return e;
}

export function Contact() {
  const [form, setForm] = useState({ name: '', email: '', organization: '', role: '', message: '', website: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [ref, setRef] = useState('');
  const [serverError, setServerError] = useState('');
  const set = (k: keyof typeof form) => (ev: { target: { value: string } }) => setForm({ ...form, [k]: ev.target.value });

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setState('sending');
    setServerError('');
    try {
      const res = await fetch(`${API}/public/contact`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, organization: form.organization || undefined }) });
      if (res.status === 429) throw new Error('Trop de demandes envoyées. Réessayez dans quelques minutes.');
      if (!res.ok) throw new Error("Votre demande n'a pas pu être enregistrée. Vérifiez les champs et réessayez.");
      const body = await res.json();
      setRef(body.reference ?? '');
      setState('done');
    } catch (err) {
      setServerError(err instanceof TypeError ? 'Le service est momentanément injoignable. Réessayez plus tard.' : (err as Error).message);
      setState('error');
    }
  }

  return (
    <Section id="contact" eyebrow="Contact" title="Parlons de votre établissement." intro="Démonstration, phase pilote ou partenariat technique : décrivez votre besoin, nous revenons vers vous." tone="teal">
      <div className="grid lg:grid-cols-[1fr_1.3fr] gap-12 items-start">
        <div className="space-y-6 text-teal-50">
          <p>Une démonstration présente les trois applications sur un environnement de données fictives : identification par carte ou QR, dossier patient, prescription, administration infirmière et tableaux de bord.</p>
          <p className="text-[13.5px] text-teal-200">Les informations transmises servent uniquement à répondre à votre demande. N'indiquez aucune donnée médicale dans ce formulaire.</p>
        </div>
        <div className="rounded-xl bg-surface text-ink-900 p-7">
          {state === 'done' ? (
            <div className="py-10 text-center" role="status">
              <CheckCircle2 className="h-10 w-10 text-ok-500 mx-auto" />
              <p className="mt-4 h-display text-[24px]">Demande reçue</p>
              <p className="mt-2 text-ink-700">Merci, nous revenons vers vous rapidement.</p>
              {ref && <p className="mt-3 text-[14px] text-ink-500">Référence : <span className="num font-semibold text-ink-900">{ref}</span></p>}
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="grid sm:grid-cols-2 gap-4">
              <Field label="Nom complet" error={errors.name}><input value={form.name} onChange={set('name')} autoComplete="name" className={inp(errors.name)} /></Field>
              <Field label="E-mail professionnel" error={errors.email}><input type="email" value={form.email} onChange={set('email')} autoComplete="email" className={inp(errors.email)} /></Field>
              <Field label="Organisation (facultatif)"><input value={form.organization} onChange={set('organization')} autoComplete="organization" className={inp()} /></Field>
              <Field label="Vous êtes" error={errors.role}>
                <select value={form.role} onChange={set('role')} className={inp(errors.role)}>
                  <option value="">Choisir…</option>
                  {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              </Field>
              <div className="sm:col-span-2"><Field label="Message" error={errors.message}><textarea rows={5} value={form.message} onChange={set('message')} className={inp(errors.message) + ' h-auto py-2.5'} /></Field></div>
              <div className="absolute -left-[9999px]" aria-hidden><label>Site web<input tabIndex={-1} autoComplete="off" value={form.website} onChange={set('website')} /></label></div>
              {state === 'error' && <p role="alert" className="sm:col-span-2 rounded-md bg-crit-50 text-crit-700 px-3 py-2 text-[14px]">{serverError}</p>}
              <div className="sm:col-span-2 flex items-center justify-between gap-4">
                <p className="text-[12.5px] text-ink-500">Champs obligatoires sauf mention contraire.</p>
                <button type="submit" disabled={state === 'sending'} className="h-11 px-5 inline-flex items-center gap-2 rounded-md bg-teal-700 text-white font-medium hover:bg-teal-800 disabled:opacity-60">
                  {state === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />}Envoyer la demande
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Section>
  );
}

const inp = (err?: string) => `w-full h-11 rounded-md border bg-surface px-3 text-[15px] ${err ? 'border-crit-500' : 'border-ink-300 focus:border-teal-500'}`;
function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[13.5px] font-medium text-ink-700 mb-1.5">{label}</span>
      {children}
      {error && <span className="block mt-1 text-[13px] text-crit-700">{error}</span>}
    </label>
  );
}
