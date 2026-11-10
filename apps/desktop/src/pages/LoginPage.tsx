import { LOCALES, type Locale } from '@s7etna/i18n';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, FlaskConical } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { LogoMark, Wordmark } from '@/components/Logo';
import { Button, ErrorState, Field, Input } from '@/components/ui';
import { api, ApiRequestError } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { connectRealtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';

export function LoginPage() {
  const { t, locale, setLocale } = useI18n();
  const setUser = useSession((s) => s.setUser);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const demo = useQuery({
    queryKey: ['demo-accounts'],
    queryFn: () => api().get<{ enabled: boolean; accounts: { username: string; displayName: string; role: string; facility: { name: string; city: string } | null }[] }>('/auth/demo-accounts'),
    retry: 1,
  });

  const done = (u: Parameters<typeof setUser>[0]) => {
    if (u?.role === 'PATIENT') {
      setError(new ApiRequestError(400, null, t('auth.patientsUseMobile')));
      api().logout();
      return;
    }
    setUser(u);
    connectRealtime();
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy('form');
    setError(null);
    try {
      const r = await api().login(email, password, 'S7ETNA Desktop');
      done(r.user);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const demoLogin = async (username: string) => {
    setBusy(username);
    setError(null);
    try {
      done((await api().demoLogin(username)).user);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  };

  const errText = error instanceof ApiRequestError && error.code === 'INVALID_CREDENTIALS' ? t('auth.invalid') : error instanceof ApiRequestError && error.code === 'ACCOUNT_LOCKED' ? t('auth.locked') : null;

  return (
    <div className="min-h-full grid grid-cols-[1.05fr_1fr]">
      <div className="relative bg-teal-700 text-white p-12 flex flex-col justify-between overflow-hidden">
        <Wordmark inverted />
        <div className="relative z-10 max-w-md">
          <p className="text-teal-100 text-sm uppercase tracking-[0.18em] mb-4">{t('auth.title')}</p>
          <h1 className="text-[34px] leading-tight font-semibold text-white">{t('brand.slogan')}</h1>
          <p className="font-arabic text-teal-100 text-xl mt-4" dir="rtl">هوية طبية واحدة، ومنظومة صحية متكاملة.</p>
        </div>
        <div className="relative z-10 text-xs text-teal-100/80">S7ETNA · {t('auth.demoEnv')}</div>
        <div className="absolute -end-24 -bottom-24 opacity-[0.08]"><LogoMark size={460} inverted /></div>
      </div>

      <div className="flex items-center justify-center p-10">
        <div className="w-full max-w-[420px]">
          <div className="flex justify-end mb-8">
            <select value={locale} onChange={(e) => setLocale(e.target.value as Locale)} className="h-8 rounded-md border border-ink-200 bg-surface px-2 text-[13px]">
              {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <h2 className="text-[22px] font-semibold mb-6">{t('auth.title')}</h2>
          <form onSubmit={submit} className="space-y-4">
            <Field label={t('auth.email')}><Input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
            <Field label={t('auth.password')}><Input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
            {error ? errText ? <p className="text-sm text-crit-700">{errText}</p> : <ErrorState error={error} /> : null}
            <Button type="submit" size="lg" className="w-full" loading={busy === 'form'}>{t('auth.signIn')}</Button>
          </form>

          {demo.data?.enabled && (
            <div className="mt-10">
              <div className="flex items-center gap-2 text-[13px] font-medium text-ink-700 mb-3"><FlaskConical className="h-4 w-4 text-warn-500" />{t('auth.demoAccounts')}</div>
              <div className="grid grid-cols-2 gap-2">
                {demo.data.accounts.filter((a) => a.role !== 'PATIENT').map((a) => (
                  <button key={a.username} onClick={() => demoLogin(a.username)} disabled={!!busy} className="group text-start rounded-md border border-ink-200 bg-surface px-3 py-2 hover:border-teal-400 hover:bg-teal-50/40 disabled:opacity-50">
                    <div className="flex items-center justify-between text-[13px] font-medium">
                      <span>{t(`roles.${a.role}` as never)}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-teal-600 rtl:rotate-180" />
                    </div>
                    <div className="text-xs text-ink-500 truncate">{a.displayName}{a.facility ? ` · ${a.facility.city}` : ''}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
          {demo.isError && <p className="mt-6 text-xs text-ink-500">API: {api().baseUrl}</p>}
        </div>
      </div>
    </div>
  );
}
