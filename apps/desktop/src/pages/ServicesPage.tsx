import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, Phone, Plus, Stethoscope, UserRound } from 'lucide-react';
import { useState } from 'react';
import { Meter, Skeleton } from '@/components/data';
import { Badge, Button, Card, Dialog, Field, Input, PageHeader, Select, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useOverview } from './dashboards/AdminDashboard';

interface Dep { id: string; name: string; code: string; floor: string | null; staffCount: number; beds: number; available: number; head: string | null; phoneExt: string | null; description: string | null }

/** Hospital services: head of department, extension, staffing and live bed occupancy. */
export function ServicesPage() {
  const { t } = useI18n();
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api().get<Dep[]>('/departments') });
  const ov = useOverview();
  const [room, setRoom] = useState(false);
  const [dep, setDep] = useState(false);
  const stats = new Map(ov.data?.departments.map((d) => [d.id, d]));
  return (
    <>
      <PageHeader title={t('services.title')} subtitle={t('services.subtitle')} actions={<><Button variant="secondary" icon={<BedDouble className="h-4 w-4" />} onClick={() => setRoom(true)}>{t('services.addRoom')}</Button><Button icon={<Plus className="h-4 w-4" />} onClick={() => setDep(true)}>{t('admin.newDepartment')}</Button></>} />
      {deps.isLoading ? <Skeleton className="h-64" /> : (
        <div className="grid grid-cols-2 gap-4">
          {deps.data?.map((d) => {
            const s = stats.get(d.id);
            return (
              <Card key={d.id}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2"><h3 className="text-[15px] font-semibold">{d.name}</h3><Badge>{d.code}</Badge></div>
                    {d.description && <p className="text-[12.5px] text-ink-500 mt-1">{d.description}</p>}
                  </div>
                  {d.floor && <span className="text-[12px] text-ink-500 whitespace-nowrap">{t('services.floor')} {d.floor}</span>}
                </div>
                <div className="mt-4 grid grid-cols-3 gap-4 text-[12.5px]">
                  <div className="flex items-center gap-2 text-ink-700"><UserRound className="h-3.5 w-3.5 text-ink-400" />{d.head ?? '—'}</div>
                  <div className="flex items-center gap-2 text-ink-700"><Stethoscope className="h-3.5 w-3.5 text-ink-400" /><span className="num">{d.staffCount}</span> {t('nav.staff').toLowerCase()}</div>
                  <div className="flex items-center gap-2 text-ink-700"><Phone className="h-3.5 w-3.5 text-ink-400" /><span className="num">{d.phoneExt ? t('services.ext', { n: d.phoneExt }) : '—'}</span></div>
                </div>
                {d.beds > 0 ? (
                  <div className="mt-4 pt-4 border-t border-ink-100 grid grid-cols-[1fr_auto] items-center gap-4">
                    <Meter value={d.beds - d.available} max={d.beds} label={t('admin.kpi.occupancy')} />
                    <div className="text-[12.5px] text-ink-500 text-end"><span className="num text-ok-700 font-semibold">{d.available}</span> {t('admissions.AVAILABLE').toLowerCase()}{s?.cleaning ? <> · <span className="num">{s.cleaning}</span> {t('admissions.CLEANING').toLowerCase()}</> : null}</div>
                  </div>
                ) : <p className="mt-4 pt-4 border-t border-ink-100 text-[12.5px] text-ink-500">{t('services.noBeds')}</p>}
                {s && <p className="mt-2 text-[12px] text-ink-500 num">{s.consultations30d} {t('admin.kpi.consultations').toLowerCase()} · {t('admin.kpi.last30').toLowerCase()}</p>}
              </Card>
            );
          })}
        </div>
      )}
      {room && <RoomDialog deps={deps.data ?? []} onClose={() => setRoom(false)} />}
      {dep && <DepDialog onClose={() => setDep(false)} />}
    </>
  );
}

function RoomDialog({ deps, onClose }: { deps: Dep[]; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ departmentId: deps[0]?.id ?? '', number: '', beds: '2' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post('/rooms', { ...f, beds: Number(f.beds) });
      qc.invalidateQueries({ queryKey: ['departments'] });
      qc.invalidateQueries({ queryKey: ['beds'] });
      toast.ok(t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('services.addRoom')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={!f.number.trim() || !f.departmentId} onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-3 gap-3">
        <Field label={t('admissions.department')} className="col-span-3"><Select value={f.departmentId} onChange={(e) => setF({ ...f, departmentId: e.target.value })}>{deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label={t('admissions.room')} className="col-span-2"><Input value={f.number} onChange={(e) => setF({ ...f, number: e.target.value.toUpperCase() })} placeholder="CARD-207" /></Field>
        <Field label={t('nav.beds')}><Input type="number" min={1} max={8} value={f.beds} onChange={(e) => setF({ ...f, beds: e.target.value })} /></Field>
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
    <Dialog open onClose={onClose} title={t('admin.newDepartment')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button disabled={f.name.trim().length < 2 || !/^[A-Z0-9_-]{2,12}$/.test(f.code)} onClick={save}>{t('common.save')}</Button></>}>
      <div className="grid grid-cols-4 gap-3">
        <Field label={t('admin.name')} className="col-span-2"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label={t('admin.code')}><Input value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} /></Field>
        <Field label={t('services.floor')}><Input value={f.floor} onChange={(e) => setF({ ...f, floor: e.target.value })} /></Field>
      </div>
    </Dialog>
  );
}
