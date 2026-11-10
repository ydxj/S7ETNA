import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, UserX } from 'lucide-react';
import { useState } from 'react';
import { SearchInput, Segmented, useConfirm } from '@/components/data';
import { Badge, Button, Card, Checkbox, Dialog, ErrorState, Field, Input, PageHeader, Select, Spinner, Tabs, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Staff { id: string; role: string; title: string | null; active: boolean; emergencyCapable: boolean; user: { id: string; email: string; displayName: string; lastLoginAt: string | null }; department: { id: string; name: string } | null }
interface Dep { id: string; name: string; code: string; floor: string | null; staffCount: number; beds: number; available: number }

export function AdminPage() {
  const { t, dt } = useI18n();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'staff' | 'departments'>('staff');
  const staff = useQuery({ queryKey: ['staff'], queryFn: () => api().get<Staff[]>('/staff') });
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api().get<Dep[]>('/departments') });
  const [newStaff, setNewStaff] = useState(false);
  const [newDep, setNewDep] = useState(false);
  const [q, setQ] = useState('');
  const [role, setRole] = useState<'ALL' | 'DOCTOR' | 'NURSE' | 'OTHER'>('ALL');
  const { confirm, element } = useConfirm();
  const needle = q.trim().toLowerCase();
  const filtered = (staff.data ?? []).filter((s) =>
    (role === 'ALL' || (role === 'OTHER' ? !['DOCTOR', 'NURSE'].includes(s.role) : s.role === role)) &&
    (!needle || `${s.user.displayName} ${s.user.email} ${s.department?.name ?? ''}`.toLowerCase().includes(needle)),
  );
  const count = (r: string) => (staff.data ?? []).filter((s) => (r === 'OTHER' ? !['DOCTOR', 'NURSE'].includes(s.role) : s.role === r)).length;
  const toggle = async (s: Staff) => {
    if (s.active && !(await confirm({ title: `${t('admin.deactivate')} — ${s.user.displayName}`, body: t('staffx.deactivateBody'), danger: true, confirmLabel: t('admin.deactivate') }))) return;
    try {
      await api().patch(`/staff/${s.id}`, { active: !s.active });
      qc.invalidateQueries({ queryKey: ['staff'] });
      toast.ok(s.active ? t('staffx.deactivated') : t('staffx.reactivated'));
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <>
      {element}
      <PageHeader title={t('nav.staff')} actions={tab === 'staff' ? <Button icon={<Plus className="h-4 w-4" />} onClick={() => setNewStaff(true)}>{t('admin.newStaff')}</Button> : <Button icon={<Plus className="h-4 w-4" />} onClick={() => setNewDep(true)}>{t('admin.newDepartment')}</Button>} />
      <Tabs value={tab} onChange={setTab} items={[{ value: 'staff', label: t('nav.staff'), count: staff.data?.length }, { value: 'departments', label: t('nav.departments'), count: deps.data?.length }]} />
      <div className="mt-5">
        {tab === 'staff' && (staff.isLoading ? <Spinner /> : staff.isError ? <ErrorState error={staff.error} /> : (
          <Card padded={false}>
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 border-b border-ink-100">
              <div className="w-72"><SearchInput value={q} onChange={setQ} placeholder={t('staffx.search')} /></div>
              <Segmented value={role} onChange={setRole} items={[{ value: 'ALL', label: t('staffx.all'), count: staff.data?.length }, { value: 'DOCTOR', label: t('roles.DOCTOR'), count: count('DOCTOR') }, { value: 'NURSE', label: t('roles.NURSE'), count: count('NURSE') }, { value: 'OTHER', label: t('staffx.other'), count: count('OTHER') }]} />
            </div>
            {!filtered.length && <p className="px-5 py-8 text-sm text-ink-500 text-center">{t('staffx.none')}</p>}
            <table className="w-full text-sm">
              <thead><tr className="border-b border-ink-100 text-xs text-ink-500"><th className="text-start font-medium px-5 py-2">{t('admin.name')}</th><th className="text-start font-medium">{t('admin.role')}</th><th className="text-start font-medium">{t('admissions.department')}</th><th className="text-start font-medium">{t('admin.lastLogin')}</th><th /></tr></thead>
              <tbody className="divide-y divide-ink-100">
                {filtered.map((s) => (
                  <tr key={s.id} className={s.active ? '' : 'opacity-50'}>
                    <td className="px-5 py-2.5"><div className="font-medium">{s.user.displayName}</div><div className="text-xs text-ink-500">{s.user.email}</div></td>
                    <td><Badge tone="teal">{t(`roles.${s.role}` as never)}</Badge> {s.emergencyCapable && <Badge tone="crit">{t('admin.emergency')}</Badge>}</td>
                    <td>{s.department?.name ?? '—'}</td>
                    <td className="num text-ink-500">{s.user.lastLoginAt ? dt(s.user.lastLoginAt) : '—'}</td>
                    <td className="pe-5 text-end"><Button size="sm" variant="quiet" icon={<UserX className="h-4 w-4" />} onClick={() => toggle(s)}>{s.active ? t('admin.deactivate') : t('admin.reactivate')}</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        ))}
        {tab === 'departments' && (
          <div className="grid grid-cols-3 gap-4">
            {deps.data?.map((d) => (
              <Card key={d.id}><div className="flex justify-between"><div className="font-semibold">{d.name}</div><Badge>{d.code}</Badge></div><div className="mt-3 grid grid-cols-3 text-center text-sm"><div><div className="num text-lg font-semibold">{d.staffCount}</div><div className="text-xs text-ink-500">{t('nav.staff')}</div></div><div><div className="num text-lg font-semibold">{d.beds}</div><div className="text-xs text-ink-500">{t('nav.beds')}</div></div><div><div className="num text-lg font-semibold text-ok-700">{d.available}</div><div className="text-xs text-ink-500">{t('admissions.AVAILABLE')}</div></div></div></Card>
            ))}
          </div>
        )}
      </div>
      {newStaff && <StaffDialog deps={deps.data ?? []} onClose={() => setNewStaff(false)} />}
      {newDep && <DepDialog onClose={() => setNewDep(false)} />}
    </>
  );
}

function StaffDialog({ deps, onClose }: { deps: Dep[]; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ email: '', displayName: '', role: 'NURSE', departmentId: '', title: '', temporaryPassword: '', emergencyCapable: false });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/staff', { ...f, departmentId: f.departmentId || undefined, title: f.title || undefined });
      qc.invalidateQueries({ queryKey: ['staff'] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('admin.newStaff')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('admin.name')} required><Input value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} /></Field>
        <Field label={t('auth.email')} required><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label={t('admin.role')}><Select value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}>{['DOCTOR', 'NURSE', 'RECEPTIONIST', 'LAB_TECHNICIAN', 'HOSPITAL_ADMIN'].map((r) => <option key={r} value={r}>{t(`roles.${r}` as never)}</option>)}</Select></Field>
        <Field label={t('admissions.department')}><Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}><option value="">—</option>{deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label={t('auth.password')} hint={t('admin.passwordHint')} className="col-span-2"><Input type="password" value={f.temporaryPassword} onChange={(e) => setF({ ...f, temporaryPassword: e.target.value })} /></Field>
        <div className="col-span-2"><Checkbox checked={f.emergencyCapable} onChange={(v) => setF({ ...f, emergencyCapable: v })} label={t('emergency.title')} /></div>
      </div>
    </Dialog>
  );
}

function DepDialog({ onClose }: { onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ name: '', code: '', floor: '' });
  const save = async () => {
    try {
      await api().post('/departments', { ...f, floor: f.floor || undefined });
      qc.invalidateQueries({ queryKey: ['departments'] });
      onClose();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('admin.newDepartment')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-3 gap-3">
        <Field label={t('admin.name')} className="col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('admin.code')}><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
      </div>
    </Dialog>
  );
}
