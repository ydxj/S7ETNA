import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { DataTable, SearchInput, Segmented, useConfirm } from '@/components/data';
import { Badge, Button, Checkbox, Dialog, ErrorState, Field, Input, PageHeader, Select, toast } from '@/components/ui';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

const TYPES = ['CHU', 'CHR', 'CHP', 'HOPITAL_PUBLIC', 'CLINIQUE_PRIVEE', 'CENTRE_SANTE'] as const;
const STATUSES = ['ACTIVE', 'LIMITED', 'SUSPENDED', 'CLOSED'] as const;
type HType = (typeof TYPES)[number];
type HStatus = (typeof STATUSES)[number];

interface Hospital {
  id: string; organizationId: string; name: string; code: string; type: HType; status: HStatus; address: string | null; city: string; region: string | null;
  phone: string | null; email: string | null; updatedAt: string; organization: { id: string; name: string; status: string }; counts?: { departments: number; staff: number; beds: number };
}
interface Org { id: string; name: string; status: string }

const STATUS_TONE: Record<HStatus, 'ok' | 'warn' | 'crit' | 'neutral'> = { ACTIVE: 'ok', LIMITED: 'warn', SUSPENDED: 'crit', CLOSED: 'neutral' };

/** Platform team only: register and edit facilities across every organisation. */
export function HospitalsPage() {
  const { t } = useI18n();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<'ALL' | HStatus>('ALL');
  const [editing, setEditing] = useState<Hospital | 'new' | null>(null);
  const list = useQuery({ queryKey: ['platform-hospitals', q.trim(), status], queryFn: () => api().get<Hospital[]>('/platform/hospitals', { q: q.trim() || undefined, status: status === 'ALL' ? undefined : status }) });
  const orgs = useQuery({ queryKey: ['orgs'], queryFn: () => api().get<Org[]>('/organizations') });

  return (
    <>
      <PageHeader title={t('hosp.title')} subtitle={t('hosp.subtitle')} actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')} disabled={!orgs.data?.length}>{t('hosp.add')}</Button>} />
      {list.isError ? <ErrorState error={list.error} /> : (
        <div className="bg-surface rounded-lg border border-ink-100 shadow-card">
          <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100">
            <div className="w-72"><SearchInput value={q} onChange={setQ} placeholder={t('hosp.search')} /></div>
            <Segmented value={status} onChange={setStatus} items={[{ value: 'ALL', label: t('staffx.all') }, ...STATUSES.map((s) => ({ value: s, label: t(`hosp.status.${s}`) }))]} />
          </div>
          <DataTable
            loading={list.isLoading}
            rows={list.data ?? []}
            rowKey={(h) => h.id}
            onRowClick={setEditing}
            empty={<p className="text-sm text-ink-500 text-center">{t('hosp.none')}</p>}
            columns={[
              { key: 'name', header: t('hosp.name'), cell: (h) => <span className="flex items-center gap-2.5"><Building2 className="h-4 w-4 text-teal-600 shrink-0" /><span><span className="block font-medium">{h.name}</span><span className="block text-xs text-ink-500 num">{h.code} · {t(`hosp.type.${h.type}`)}</span></span></span> },
              { key: 'org', header: t('hosp.organization'), cell: (h) => <span className="text-ink-700">{h.organization.name}</span> },
              { key: 'city', header: t('hosp.city'), width: '140px', cell: (h) => h.city },
              { key: 'contact', header: t('hosp.contact'), cell: (h) => <span className="text-[13px]"><span className="block num">{h.phone ?? '—'}</span><span className="block text-ink-500">{h.email ?? ''}</span></span> },
              { key: 'size', header: t('hosp.size'), width: '150px', cell: (h) => <span className="text-[13px] text-ink-700 num">{h.counts ? t('hosp.sizeValue', { d: h.counts.departments, b: h.counts.beds, s: h.counts.staff }) : '—'}</span> },
              { key: 'status', header: t('hosp.statusLabel'), width: '130px', cell: (h) => <Badge tone={STATUS_TONE[h.status]}>{t(`hosp.status.${h.status}`)}</Badge> },
              { key: 'edit', header: '', width: '110px', align: 'end', cell: (h) => <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={(e) => { e.stopPropagation(); setEditing(h); }}>{t('hosp.edit')}</Button> },
            ]}
          />
        </div>
      )}
      {editing && <HospitalDialog hospital={editing === 'new' ? null : editing} orgs={orgs.data ?? []} onClose={() => setEditing(null)} />}
    </>
  );
}

interface Form { organizationId: string; name: string; code: string; type: HType; status: HStatus; address: string; city: string; region: string; phone: string; email: string; withAdmin: boolean; adminName: string; adminEmail: string; adminPassword: string }
type Errors = Partial<Record<keyof Form, string>>;
const PHONE = /^(\+212|0)[5-7]\d{8}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PASSWORD = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{10,}$/;

function HospitalDialog({ hospital, orgs, onClose }: { hospital: Hospital | null; orgs: Org[]; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const [f, setF] = useState<Form>({
    organizationId: hospital?.organizationId ?? orgs[0]?.id ?? '', name: hospital?.name ?? '', code: hospital?.code ?? '', type: hospital?.type ?? 'HOPITAL_PUBLIC',
    status: hospital?.status ?? 'ACTIVE', address: hospital?.address ?? '', city: hospital?.city ?? '', region: hospital?.region ?? '', phone: hospital?.phone ?? '', email: hospital?.email ?? '',
    withAdmin: false, adminName: '', adminEmail: '', adminPassword: '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }));

  const validate = (): Errors => {
    const e: Errors = {};
    if (!f.organizationId) e.organizationId = t('hosp.err.required');
    if (f.name.trim().length < 3) e.name = t('hosp.err.name');
    if (!/^[A-Z0-9-]{3,20}$/.test(f.code.trim().toUpperCase())) e.code = t('hosp.err.code');
    if (f.address.trim().length < 5) e.address = t('hosp.err.address');
    if (f.city.trim().length < 2) e.city = t('hosp.err.required');
    if (!PHONE.test(f.phone.replace(/[\s.-]/g, ''))) e.phone = t('hosp.err.phone');
    if (f.email.trim() && !EMAIL.test(f.email.trim())) e.email = t('hosp.err.email');
    if (!hospital && f.withAdmin) {
      if (f.adminName.trim().length < 3) e.adminName = t('hosp.err.required');
      if (!EMAIL.test(f.adminEmail.trim())) e.adminEmail = t('hosp.err.email');
      if (!PASSWORD.test(f.adminPassword)) e.adminPassword = t('hosp.err.password');
    }
    return e;
  };

  const save = async () => {
    const e = validate();
    setErrors(e);
    setServerError(null);
    if (Object.keys(e).length) return;
    const payload = {
      organizationId: f.organizationId, name: f.name.trim(), code: f.code.trim().toUpperCase(), type: f.type, status: f.status, address: f.address.trim(), city: f.city.trim(),
      region: f.region.trim() || undefined, phone: f.phone.replace(/[\s.-]/g, ''), email: f.email.trim() || undefined,
    };
    if (hospital) {
      const statusChange = f.status !== hospital.status;
      const orgChange = f.organizationId !== hospital.organizationId;
      if ((statusChange && (f.status === 'SUSPENDED' || f.status === 'CLOSED')) || orgChange) {
        const ok = await confirm({
          title: t('hosp.confirmTitle', { name: hospital.name }),
          body: [statusChange ? t('hosp.confirmStatus', { status: t(`hosp.status.${f.status}`) }) : '', orgChange ? t('hosp.confirmOrg') : ''].filter(Boolean).join(' '),
          danger: true,
          confirmLabel: t('common.save'),
        });
        if (!ok) return;
      }
    }
    setBusy(true);
    try {
      if (hospital) await api().patch(`/platform/hospitals/${hospital.id}`, { ...payload, expectedUpdatedAt: hospital.updatedAt });
      else await api().post('/platform/hospitals', f.withAdmin ? { ...payload, initialAdmin: { name: f.adminName.trim(), email: f.adminEmail.trim(), temporaryPassword: f.adminPassword } } : payload);
      await Promise.all([qc.invalidateQueries({ queryKey: ['platform-hospitals'] }), qc.invalidateQueries({ queryKey: ['orgs'] })]);
      toast.ok(hospital ? t('hosp.updated') : t('hosp.created'));
      onClose();
    } catch (err) {
      const code = err instanceof ApiRequestError ? err.code : undefined;
      if (code === 'HOSPITAL_CODE_TAKEN') setErrors((x) => ({ ...x, code: t('hosp.err.codeTaken') }));
      else if (code === 'ADMIN_EMAIL_TAKEN') setErrors((x) => ({ ...x, adminEmail: t('hosp.err.emailTaken') }));
      else if (code === 'HOSPITAL_HAS_ACTIVITY') setErrors((x) => ({ ...x, organizationId: t('hosp.err.hasActivity') }));
      else if (code === 'STALE_VERSION') setServerError(t('hosp.err.stale'));
      else setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} width="max-w-2xl" title={hospital ? t('hosp.editTitle', { name: hospital.name }) : t('hosp.add')}
      footer={<><Button variant="quiet" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button onClick={save} loading={busy}>{hospital ? t('common.save') : t('hosp.create')}</Button></>}>
      {element}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <Field label={t('hosp.name')} required error={errors.name} className="col-span-2"><Input value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={160} autoFocus /></Field>
        <Field label={t('hosp.code')} required error={errors.code} hint={t('hosp.codeHint')}><Input value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase())} maxLength={20} className="num" /></Field>
        <Field label={t('hosp.typeLabel')} required><Select value={f.type} onChange={(e) => set('type', e.target.value as HType)}>{TYPES.map((x) => <option key={x} value={x}>{t(`hosp.type.${x}`)}</option>)}</Select></Field>
        <Field label={t('hosp.organization')} required error={errors.organizationId} hint={hospital ? t('hosp.orgHint') : undefined}><Select value={f.organizationId} onChange={(e) => set('organizationId', e.target.value)}>{orgs.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</Select></Field>
        <Field label={t('hosp.statusLabel')} required hint={t('hosp.statusHint')}><Select value={f.status} onChange={(e) => set('status', e.target.value as HStatus)}>{STATUSES.map((x) => <option key={x} value={x}>{t(`hosp.status.${x}`)}</option>)}</Select></Field>
        <Field label={t('hosp.address')} required error={errors.address} className="col-span-2"><Input value={f.address} onChange={(e) => set('address', e.target.value)} maxLength={240} /></Field>
        <Field label={t('hosp.city')} required error={errors.city}><Input value={f.city} onChange={(e) => set('city', e.target.value)} maxLength={80} /></Field>
        <Field label={t('hosp.region')}><Input value={f.region} onChange={(e) => set('region', e.target.value)} maxLength={80} /></Field>
        <Field label={t('hosp.phone')} required error={errors.phone}><Input value={f.phone} onChange={(e) => set('phone', e.target.value)} inputMode="tel" placeholder="+212 5XX XX XX XX" className="num" /></Field>
        <Field label={t('hosp.email')} error={errors.email}><Input type="email" value={f.email} onChange={(e) => set('email', e.target.value)} maxLength={160} /></Field>
        {!hospital && (
          <div className="col-span-2 space-y-3 pt-1">
            <Checkbox checked={f.withAdmin} onChange={(v) => set('withAdmin', v)} label={t('hosp.withAdmin')} description={t('hosp.withAdminHint')} />
            {f.withAdmin && (
              <div className="grid grid-cols-3 gap-3">
                <Field label={t('hosp.adminName')} required error={errors.adminName}><Input value={f.adminName} onChange={(e) => set('adminName', e.target.value)} /></Field>
                <Field label={t('hosp.adminEmail')} required error={errors.adminEmail}><Input type="email" value={f.adminEmail} onChange={(e) => set('adminEmail', e.target.value)} /></Field>
                <Field label={t('hosp.adminPassword')} required error={errors.adminPassword} hint={t('admin.passwordHint')}><Input type="password" value={f.adminPassword} onChange={(e) => set('adminPassword', e.target.value)} autoComplete="new-password" /></Field>
              </div>
            )}
          </div>
        )}
        {serverError && <p role="alert" className="col-span-2 rounded-md bg-crit-50 text-crit-700 px-3 py-2 text-sm">{serverError}</p>}
      </div>
    </Dialog>
  );
}
