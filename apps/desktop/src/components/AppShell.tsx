import { LOCALES, type Locale, type TranslationKey } from '@s7etna/i18n';
import { PERMISSIONS, type Permission } from '@s7etna/shared-types';
import { displayMedicalId } from '@s7etna/shared-utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity, BarChart3, BedDouble, Bell, Building2, CalendarDays, ClipboardList, FlaskConical, Hospital, LayoutDashboard, LogOut, Pill, ScanLine,
  Search, ShieldAlert, ShieldCheck, Siren, Stethoscope, UserPlus, Users, UsersRound, Wifi, WifiOff,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useOnline } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import { Avatar } from './data';
import { Wordmark } from './Logo';
import { Badge, cx } from './ui';

interface NavItem { to: string; key: TranslationKey; icon: ReactNode; perm?: Permission; roles?: string[] }
interface NavGroup { key: TranslationKey; items: NavItem[] }

const I = (C: typeof Activity) => <C className="h-[17px] w-[17px]" strokeWidth={1.75} />;

const NAV: NavGroup[] = [
  { key: 'navGroup.work', items: [
    { to: '/', key: 'nav.dashboard', icon: I(LayoutDashboard) },
    { to: '/identify', key: 'nav.identify', icon: I(ScanLine), perm: PERMISSIONS.PATIENT_IDENTIFY },
    { to: '/patients', key: 'nav.patients', icon: I(UsersRound), perm: PERMISSIONS.PATIENT_READ_ADMIN },
    { to: '/register', key: 'nav.register', icon: I(UserPlus), perm: PERMISSIONS.PATIENT_REGISTER },
    { to: '/appointments', key: 'nav.appointments', icon: I(CalendarDays), roles: ['RECEPTIONIST', 'DOCTOR', 'HOSPITAL_ADMIN'] },
  ] },
  { key: 'navGroup.care', items: [
    { to: '/consultations', key: 'nav.consultations', icon: I(Stethoscope), roles: ['DOCTOR'] },
    { to: '/medication', key: 'nav.medication', icon: I(Pill), perm: PERMISSIONS.MEDADMIN_RECORD },
    { to: '/admissions', key: 'nav.admissions', icon: I(BedDouble), roles: ['RECEPTIONIST', 'DOCTOR', 'NURSE', 'HOSPITAL_ADMIN'] },
    { to: '/laboratory', key: 'nav.laboratory', icon: I(FlaskConical), perm: PERMISSIONS.LAB_ORDER_PROCESS },
    { to: '/emergency', key: 'nav.emergency', icon: I(Siren), perm: PERMISSIONS.EMERGENCY_ACCESS },
  ] },
  { key: 'navGroup.management', items: [
    { to: '/services', key: 'nav.departments', icon: I(Hospital), perm: PERMISSIONS.DEPARTMENT_MANAGE },
    { to: '/admin', key: 'nav.staff', icon: I(Users), perm: PERMISSIONS.STAFF_MANAGE },
    { to: '/reports', key: 'nav.reports', icon: I(BarChart3), perm: PERMISSIONS.HOSPITAL_DASHBOARD, roles: ['HOSPITAL_ADMIN'] },
    { to: '/audit', key: 'nav.audit', icon: I(ShieldCheck), perm: PERMISSIONS.AUDIT_READ },
    { to: '/hospitals', key: 'nav.hospitals', icon: I(Hospital), perm: PERMISSIONS.HOSPITAL_MANAGE },
    { to: '/organizations', key: 'nav.organizations', icon: I(Building2), perm: PERMISSIONS.ORG_MANAGE },
  ] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const { t, locale, setLocale } = useI18n();
  const { user, logout } = useSession();
  const online = useOnline();
  const visible = (n: NavItem) => (!n.perm || user!.permissions.includes(n.perm)) && (!n.roles || n.roles.includes(user!.role));
  const groups = NAV.map((g) => ({ ...g, items: g.items.filter(visible) })).filter((g) => g.items.length);
  const initials = user!.displayName.replace(/^Dr\s+/, '').split(' ').map((s) => s[0]).slice(0, 2).join('');

  return (
    <div className="h-full flex">
      <aside className="w-[236px] shrink-0 bg-surface border-e border-ink-200/70 flex flex-col">
        <div className="h-14 px-5 flex items-center border-b border-ink-100"><Wordmark compact /></div>
        <div className="px-4 py-3 border-b border-ink-100">
          <div className="text-[13px] font-semibold text-ink-900 truncate">{user!.membership?.hospitalName ?? 'S7ETNA'}</div>
          <div className="text-[12px] text-ink-500 truncate">{user!.membership ? `${user!.membership.hospitalCity}${user!.membership.departmentName ? ` · ${user!.membership.departmentName}` : ''}` : t('roles.PLATFORM_ADMIN')}</div>
        </div>
        <nav className="flex-1 overflow-y-auto scroll-thin px-2.5 py-3 space-y-4">
          {groups.map((g) => (
            <div key={g.key}>
              <div className="px-2.5 mb-1 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-400">{t(g.key)}</div>
              <div className="space-y-px">
                {g.items.map((n) => (
                  <NavLink key={n.to} to={n.to} end={n.to === '/'}
                    className={({ isActive }) => cx('relative flex items-center gap-2.5 rounded-md px-2.5 h-8 text-[13.5px] transition-colors', isActive ? 'bg-teal-50 text-teal-800 font-medium before:absolute before:start-0 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-full before:bg-teal-600' : 'text-ink-700 hover:bg-ink-100/60')}>
                    {n.icon}{t(n.key)}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-ink-100 flex items-center gap-2.5">
          <Avatar initials={initials} size={32} tone="ink" />
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-medium truncate">{user!.displayName}</div>
            <div className="text-[11.5px] text-ink-500">{t(`roles.${user!.role}` as TranslationKey)}</div>
          </div>
          <button title={t('common.logout')} onClick={() => logout()} className="h-8 w-8 grid place-items-center rounded-md text-ink-400 hover:text-crit-700 hover:bg-crit-50"><LogOut className="h-4 w-4 rtl:rotate-180" /></button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 shrink-0 bg-surface border-b border-ink-200/70 flex items-center gap-3 px-6">
          {user!.permissions.includes(PERMISSIONS.PATIENT_READ_ADMIN) ? <GlobalSearch /> : <div className="flex-1" />}
          {user!.permissions.includes(PERMISSIONS.PATIENT_IDENTIFY) && (
            <NavLink to="/identify" className="h-8 px-3 inline-flex items-center gap-2 rounded-md bg-teal-600 text-white text-[13px] font-medium hover:bg-teal-700"><ScanLine className="h-4 w-4" />{t('identify.short')}</NavLink>
          )}
          <span className={cx('hidden xl:flex items-center gap-1.5 text-[12px]', online ? 'text-ink-500' : 'text-warn-700')}>{online ? <Wifi className="h-3.5 w-3.5 text-ok-500" /> : <WifiOff className="h-3.5 w-3.5" />}{online ? t('common.online') : t('common.offline')}</span>
          <select aria-label={t('common.language')} value={locale} onChange={(e) => setLocale(e.target.value as Locale)} className="h-8 rounded-md border border-ink-200 bg-surface px-2 text-[13px]">
            {LOCALES.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <Notifications />
        </header>
        <main className="flex-1 overflow-y-auto scroll-thin bg-canvas">
          <div className="max-w-[1400px] mx-auto px-7 py-6">{children}</div>
        </main>
      </div>
    </div>
  );
}

/** Patient lookup by Medical ID, name or phone across the facility's directory. */
function GlobalSearch() {
  const { t } = useI18n();
  const nav = useNavigate();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [debounced, setDebounced] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const h = setTimeout(() => setDebounced(q.trim()), 220); return () => clearTimeout(h); }, [q]);
  useEffect(() => {
    const h = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); box.current?.querySelector('input')?.focus(); } };
    window.addEventListener('mousedown', h);
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('mousedown', h); window.removeEventListener('keydown', k); };
  }, []);
  const res = useQuery({
    queryKey: ['global-search', debounced], enabled: debounced.length >= 2,
    queryFn: () => api().get<{ items: { id: string; medicalId: string; firstName: string; lastName: string; dateOfBirth: string; photoInitials: string; admission: { department: string; bed: string | null } | null }[] }>('/patients-directory', { q: debounced, pageSize: 7 }),
  });
  const go = (id: string) => { setOpen(false); setQ(''); nav(`/patients/${id}`); };
  return (
    <div ref={box} className="relative flex-1 max-w-[520px]">
      <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-400" />
      <input value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} placeholder={t('search.placeholder')}
        onKeyDown={(e) => { if (e.key === 'Enter' && res.data?.items[0]) go(res.data.items[0].id); if (e.key === 'Escape') setOpen(false); }}
        className="h-9 w-full rounded-md border border-ink-200 bg-canvas ps-9 pe-14 text-[13.5px] placeholder:text-ink-400 focus:bg-surface focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-100" />
      <kbd className="absolute end-2.5 top-1/2 -translate-y-1/2 text-[10.5px] text-ink-400 border border-ink-200 rounded px-1.5 py-0.5 bg-surface">Ctrl K</kbd>
      {open && debounced.length >= 2 && (
        <div className="absolute top-11 inset-x-0 z-40 bg-surface rounded-lg border border-ink-200 shadow-pop overflow-hidden">
          {res.isLoading ? <div className="px-4 py-3 text-sm text-ink-500">{t('common.loading')}</div> : !res.data?.items.length ? <div className="px-4 py-3 text-sm text-ink-500">{t('search.none')}</div> : (
            <ul>
              {res.data.items.map((p) => (
                <li key={p.id}>
                  <button onClick={() => go(p.id)} className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-teal-50/60 text-start">
                    <Avatar initials={p.photoInitials} size={30} />
                    <span className="flex-1 min-w-0"><span className="block text-[13.5px] font-medium truncate">{p.firstName} {p.lastName}</span><span className="block text-[12px] text-ink-500 num">{displayMedicalId(p.medicalId)}</span></span>
                    {p.admission && <Badge tone="teal">{p.admission.department}{p.admission.bed ? ` · ${p.admission.bed}` : ''}</Badge>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button onClick={() => { setOpen(false); nav(`/patients?q=${encodeURIComponent(debounced)}`); }} className="w-full px-4 py-2 text-[12.5px] text-teal-700 border-t border-ink-100 hover:bg-canvas text-start">{t('search.openDirectory')}</button>
        </div>
      )}
    </div>
  );
}

function Notifications() {
  const { t, dt } = useI18n();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api().get<{ items: { id: string; title: string; body: string; link: string | null; readAt: string | null; createdAt: string; kind: string }[]; unread: number }>('/notifications'),
    refetchInterval: 60_000,
  });
  const markRead = async (id: string, link: string | null) => {
    await api().post(`/notifications/${id}/read`);
    qc.invalidateQueries({ queryKey: ['notifications'] });
    setOpen(false);
    if (link) nav(link);
  };
  const readAll = async () => {
    await api().post('/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
  };
  return (
    <div className="relative">
      <button onClick={() => setOpen((o) => !o)} className="relative h-8 w-8 grid place-items-center rounded-md hover:bg-ink-100/60" aria-label={t('notifications.title')}>
        <Bell className="h-[17px] w-[17px] text-ink-700" strokeWidth={1.75} />
        {!!q.data?.unread && <span className="absolute -top-0.5 -end-0.5 min-w-[16px] h-4 px-1 rounded-full bg-crit-500 text-white text-[10px] grid place-items-center num">{q.data.unread}</span>}
      </button>
      {open && (
        <div className="absolute end-0 top-10 w-[400px] bg-surface rounded-lg border border-ink-200 shadow-pop z-40">
          <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100">
            <span className="font-semibold text-sm">{t('notifications.title')}</span>
            {!!q.data?.unread && <button onClick={readAll} className="text-[12.5px] text-teal-700 hover:underline">{t('notifications.readAll')}</button>}
          </div>
          <div className="max-h-[440px] overflow-y-auto scroll-thin">
            {!q.data?.items.length && <p className="px-4 py-10 text-center text-sm text-ink-500">{t('notifications.none')}</p>}
            {q.data?.items.map((n) => (
              <button key={n.id} onClick={() => markRead(n.id, n.link)} className={cx('w-full text-start px-4 py-3 border-b border-ink-100/70 hover:bg-canvas flex gap-3', !n.readAt && 'bg-teal-50/40')}>
                <span className={cx('mt-0.5 h-7 w-7 rounded-md grid place-items-center shrink-0', n.kind === 'SECURITY' ? 'bg-warn-50 text-warn-700' : n.kind === 'LAB_RESULT_AVAILABLE' ? 'bg-blue-50 text-blue-600' : 'bg-teal-50 text-teal-700')}>
                  {n.kind === 'SECURITY' ? <ShieldAlert className="h-3.5 w-3.5" /> : n.kind === 'LAB_RESULT_AVAILABLE' ? <FlaskConical className="h-3.5 w-3.5" /> : <Activity className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium">{n.title}</span>
                  <span className="block text-[12.5px] text-ink-700 mt-0.5">{n.body}</span>
                  <span className="block text-[11.5px] text-ink-400 mt-1 num">{dt(n.createdAt)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
