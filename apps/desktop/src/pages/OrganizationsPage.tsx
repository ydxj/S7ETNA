import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle2, Mail, Pencil, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { DataTable, Segmented, StatusDot, useConfirm } from '@/components/data';
import { Badge, Button, Card, Dialog, ErrorState, Field, Input, PageHeader, Select, Spinner, Tabs, toast } from '@/components/ui';
import { api, ApiRequestError, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

type OrgType = 'PUBLIC_HOSPITAL_GROUP' | 'UNIVERSITY_HOSPITAL' | 'PRIVATE_CLINIC' | 'LABORATORY';
const ORG_TYPES: OrgType[] = ['PUBLIC_HOSPITAL_GROUP', 'UNIVERSITY_HOSPITAL', 'PRIVATE_CLINIC', 'LABORATORY'];
interface Org { id: string; name: string; type: OrgType; status: string; city: string; updatedAt: string; hospitals: { id: string; name: string; city: string; code: string }[] }
interface ContactRequest { id: string; name: string; email: string; organization: string | null; role: string; message: string; handledAt: string | null; createdAt: string }

export function OrganizationsPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'orgs' | 'contact'>('orgs');
  const [editing, setEditing] = useState<Org | 'new' | null>(null);
  const contacts = useQuery({ queryKey: ['contact-requests'], queryFn: () => api().get<ContactRequest[]>('/organizations/contact-requests') });
  const open = contacts.data?.filter((c) => !c.handledAt).length;
  return (
    <>
      <PageHeader title={t('admin.organizations')} subtitle={t('admin.platformNote')} actions={tab === 'orgs' && <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing('new')}>{t('orgs.add')}</Button>} />
      <div className="mb-5">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'orgs', label: t('orgs.tabOrgs') }, { value: 'contact', label: t('orgs.tabContact'), count: open }]} />
      </div>
      {tab === 'orgs' ? <OrgList onEdit={setEditing} /> : <ContactList q={contacts} />}
      {editing && <OrgDialog org={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function OrgList({ onEdit }: { onEdit(o: Org): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const { confirm, element } = useConfirm();
  const q = useQuery({ queryKey: ['orgs'], queryFn: () => api().get<Org[]>('/organizations') });
  const toggle = async (o: Org) => {
    const suspend = o.status === 'ACTIVE';
    if (suspend && !(await confirm({ title: t('orgs.suspendTitle', { name: o.name }), body: t('orgs.suspendBody'), confirmLabel: t('admin.suspend'), danger: true }))) return;
    try {
      await api().post(`/organizations/${o.id}/suspension`, { suspended: suspend });
      qc.invalidateQueries({ queryKey: ['orgs'] });
      toast.ok(suspend ? t('orgs.suspended') : t('orgs.reactivated'));
    } catch (e) {
      toast.error(e);
    }
  };
  if (q.isLoading) return <Spinner />;
  if (q.isError) return <ErrorState error={q.error} />;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
      {element}
      {!q.data?.length && <Card className="lg:col-span-3"><p className="text-sm text-ink-500 text-center py-6">{t('orgs.none')}</p></Card>}
      {q.data?.map((o) => (
        <Card key={o.id}>
          <div className="flex justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold"><Building2 className="h-4 w-4 text-teal-600" />{o.name}</div>
            <Badge tone={o.status === 'ACTIVE' ? 'ok' : 'crit'}>{t(`orgs.status.${o.status}` as never)}</Badge>
          </div>
          <div className="text-xs text-ink-500 mt-1">{t(`orgs.type.${o.type}` as never)} · {o.city}</div>
          <ul className="mt-3 text-sm space-y-1">{o.hospitals.length ? o.hospitals.map((h) => <li key={h.id} className="flex justify-between"><span>{h.name}</span><span className="text-xs text-ink-400 num">{h.code}</span></li>) : <li className="text-ink-500">{t('orgs.noHospitals')} · <Link to="/hospitals" className="text-teal-700 hover:underline">{t('hosp.add')}</Link></li>}</ul>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" icon={<Pencil className="h-3.5 w-3.5" />} onClick={() => onEdit(o)}>{t('orgs.edit')}</Button>
            <Button size="sm" variant={o.status === 'ACTIVE' ? 'quiet' : 'primary'} onClick={() => toggle(o)}>{o.status === 'ACTIVE' ? t('admin.suspend') : t('admin.reactivate')}</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function ContactList({ q }: { q: ReturnType<typeof useQuery<ContactRequest[]>> }) {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'open' | 'all'>('open');
  const [sel, setSel] = useState<ContactRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const rows = (q.data ?? []).filter((c) => filter === 'all' || !c.handledAt);
  const markHandled = async (c: ContactRequest) => {
    setBusy(true);
    try {
      await api().post(`/organizations/contact-requests/${c.id}/handled`, {});
      await qc.invalidateQueries({ queryKey: ['contact-requests'] });
      toast.ok(t('orgs.handledDone'));
      setSel(null);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  if (q.isError) return <ErrorState error={q.error} />;
  return (
    <Card padded={false}>
      <div className="flex items-center justify-between px-4 py-3 border-b border-ink-100">
        <p className="text-[13px] text-ink-500">{t('orgs.contactNote')}</p>
        <Segmented value={filter} onChange={setFilter} items={[{ value: 'open', label: t('orgs.open') }, { value: 'all', label: t('orgs.all') }]} />
      </div>
      <DataTable
        loading={q.isLoading}
        rows={rows}
        rowKey={(r) => r.id}
        onRowClick={setSel}
        empty={t('orgs.noRequests')}
        columns={[
          { key: 'date', header: t('orgs.received'), width: '150px', cell: (r) => <span className="num text-ink-500">{dt(r.createdAt)}</span> },
          { key: 'name', header: t('admin.name'), cell: (r) => <span><span className="block font-medium">{r.name}</span><span className="block text-xs text-ink-500">{r.email}</span></span> },
          { key: 'org', header: t('orgs.organization'), cell: (r) => r.organization ?? '—' },
          { key: 'role', header: t('orgs.profile'), cell: (r) => t(`orgs.role.${r.role}` as never) },
          { key: 'status', header: t('orgs.state'), width: '120px', cell: (r) => <span className="inline-flex items-center gap-2"><StatusDot tone={r.handledAt ? 'ok' : 'warn'} />{r.handledAt ? t('orgs.handled') : t('orgs.toHandle')}</span> },
        ]}
      />
      <Dialog
        open={!!sel}
        onClose={() => setSel(null)}
        title={sel?.name ?? ''}
        footer={sel && (
          <>
            <a href={`mailto:${sel.email}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-ink-200 text-sm hover:border-teal-400"><Mail className="h-4 w-4" />{t('orgs.reply')}</a>
            {!sel.handledAt && <Button onClick={() => markHandled(sel)} loading={busy}><CheckCircle2 className="h-4 w-4" />{t('orgs.markHandled')}</Button>}
          </>
        )}
      >
        {sel && (
          <dl className="text-sm space-y-3">
            <div className="grid grid-cols-[120px_1fr] gap-2"><dt className="text-ink-500">E-mail</dt><dd>{sel.email}</dd></div>
            <div className="grid grid-cols-[120px_1fr] gap-2"><dt className="text-ink-500">{t('orgs.organization')}</dt><dd>{sel.organization ?? '—'}</dd></div>
            <div className="grid grid-cols-[120px_1fr] gap-2"><dt className="text-ink-500">{t('orgs.profile')}</dt><dd>{t(`orgs.role.${sel.role}` as never)}</dd></div>
            <div className="grid grid-cols-[120px_1fr] gap-2"><dt className="text-ink-500">{t('orgs.received')}</dt><dd className="num">{dt(sel.createdAt)}</dd></div>
            <div><dt className="text-ink-500 mb-1">Message</dt><dd className="whitespace-pre-wrap rounded-md bg-canvas border border-ink-100 p-3">{sel.message}</dd></div>
          </dl>
        )}
      </Dialog>
    </Card>
  );
}

function OrgDialog({ org, onClose }: { org: Org | null; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [name, setName] = useState(org?.name ?? '');
  const [type, setType] = useState<OrgType>(org?.type ?? 'PUBLIC_HOSPITAL_GROUP');
  const [city, setCity] = useState(org?.city ?? '');
  const [errors, setErrors] = useState<{ name?: string; city?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e: { name?: string; city?: string } = {};
    if (name.trim().length < 3) e.name = t('orgs.errName');
    if (city.trim().length < 2) e.city = t('hosp.err.required');
    setErrors(e);
    setServerError(null);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = { name: name.trim(), type, city: city.trim() };
      if (org) await api().patch(`/organizations/${org.id}`, { ...body, expectedUpdatedAt: org.updatedAt });
      else await api().post('/organizations', body);
      await Promise.all([qc.invalidateQueries({ queryKey: ['orgs'] }), qc.invalidateQueries({ queryKey: ['platform-hospitals'] })]);
      toast.ok(org ? t('orgs.updated') : t('orgs.created'));
      onClose();
    } catch (err) {
      const code = err instanceof ApiRequestError ? err.code : undefined;
      if (code === 'ORG_NAME_TAKEN') setErrors({ name: t('orgs.errNameTaken') });
      else if (code === 'STALE_VERSION') setServerError(t('orgs.errStale'));
      else setServerError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={org ? t('orgs.editTitle', { name: org.name }) : t('orgs.add')}
      footer={<><Button variant="quiet" onClick={onClose} disabled={busy}>{t('common.cancel')}</Button><Button onClick={save} loading={busy}>{org ? t('common.save') : t('orgs.create')}</Button></>}>
      <div className="space-y-3">
        <Field label={t('orgs.name')} required error={errors.name}><Input value={name} onChange={(e) => setName(e.target.value)} maxLength={160} autoFocus /></Field>
        <Field label={t('orgs.typeLabel')} required><Select value={type} onChange={(e) => setType(e.target.value as OrgType)}>{ORG_TYPES.map((x) => <option key={x} value={x}>{t(`orgs.type.${x}`)}</option>)}</Select></Field>
        <Field label={t('hosp.city')} required error={errors.city} hint={t('orgs.cityHint')}><Input value={city} onChange={(e) => setCity(e.target.value)} maxLength={80} /></Field>
        {!org && <p className="text-xs text-ink-500">{t('orgs.nextStep')}</p>}
        {serverError && <p role="alert" className="rounded-md bg-crit-50 text-crit-700 px-3 py-2 text-sm">{serverError}</p>}
      </div>
    </Dialog>
  );
}
