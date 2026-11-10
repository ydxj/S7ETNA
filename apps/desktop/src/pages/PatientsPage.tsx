import type { TranslationKey } from '@s7etna/i18n';
import { ageFrom, displayMedicalId } from '@s7etna/shared-utilities';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { AlertTriangle, CreditCard, UserPlus, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Avatar, DataTable, Pagination, SearchInput, Segmented } from '@/components/data';
import { Badge, Button, Card, EmptyState, ErrorState, PageHeader, Select } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';

interface Row {
  id: string; medicalId: string; firstName: string; lastName: string; dateOfBirth: string; sex: string; city: string | null; photoInitials: string;
  phone: string | null; insuranceProvider: string | null; lastVisit: string | null; nextAppointment: string | null; hasActiveCard: boolean;
  admission: { department: string; bed: string | null; since: string } | null; highAlerts: number | null;
}
interface Res { items: Row[]; total: number; page: number; pageSize: number; facets: { cities: string[] } }

const AGE: Record<string, [number?, number?]> = { all: [], child: [0, 17], adult: [18, 64], senior: [65, 120] };

export function PatientsPage() {
  const { t, d } = useI18n();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const canRegister = useCan('patient.register');
  const [q, setQ] = useState(params.get('q') ?? '');
  const [debounced, setDebounced] = useState(q);
  const [status, setStatus] = useState<'ALL' | 'ADMITTED' | 'OUTPATIENT'>('ALL');
  const [dept, setDept] = useState('');
  const [sex, setSex] = useState('');
  const [age, setAge] = useState('all');
  const [city, setCity] = useState('');
  const [sort, setSort] = useState<'name' | 'recent' | 'age'>('name');
  const [page, setPage] = useState(1);
  useEffect(() => { const h = setTimeout(() => { setDebounced(q); setPage(1); }, 250); return () => clearTimeout(h); }, [q]);
  useEffect(() => { setParams(debounced ? { q: debounced } : {}, { replace: true }); }, [debounced, setParams]);
  const deps = useQuery({ queryKey: ['departments'], queryFn: () => api().get<{ id: string; name: string; beds: number }[]>('/departments') });
  const [ageMin, ageMax] = AGE[age];
  const res = useQuery({
    queryKey: ['directory', debounced, status, dept, sex, age, city, sort, page],
    placeholderData: keepPreviousData,
    queryFn: () => api().get<Res>('/patients-directory', { q: debounced, status, departmentId: dept, sex, ageMin, ageMax, city, sort, page, pageSize: 20 }),
  });
  const reset = (fn: () => void) => { fn(); setPage(1); };

  return (
    <>
      <PageHeader title={t('directory.title')} subtitle={res.data ? t('directory.count', { n: res.data.total }) : ' '} actions={canRegister && <Button icon={<UserPlus className="h-4 w-4" />} onClick={() => nav('/register')}>{t('nav.register')}</Button>} />
      <Card padded={false}>
        <div className="flex flex-wrap items-center gap-2.5 px-5 py-3 border-b border-ink-100">
          <SearchInput value={q} onChange={setQ} placeholder={t('directory.searchPlaceholder')} className="w-[320px]" autoFocus />
          <Segmented size="sm" value={status} onChange={(v) => reset(() => setStatus(v))} items={[{ value: 'ALL', label: t('common.all') }, { value: 'ADMITTED', label: t('directory.admitted') }, { value: 'OUTPATIENT', label: t('directory.outpatient') }]} />
          <Select value={dept} onChange={(e) => reset(() => setDept(e.target.value))} className="w-48 h-8 text-[13px]"><option value="">{t('directory.allDepartments')}</option>{deps.data?.filter((x) => x.beds).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>
          <Select value={sex} onChange={(e) => reset(() => setSex(e.target.value))} className="w-32 h-8 text-[13px]"><option value="">{t('patient.sex')}</option><option value="FEMALE">{t('patient.FEMALE')}</option><option value="MALE">{t('patient.MALE')}</option></Select>
          <Select value={age} onChange={(e) => reset(() => setAge(e.target.value))} className="w-36 h-8 text-[13px]">{Object.keys(AGE).map((k) => <option key={k} value={k}>{t(`directory.age.${k}` as TranslationKey)}</option>)}</Select>
          <Select value={city} onChange={(e) => reset(() => setCity(e.target.value))} className="w-36 h-8 text-[13px]"><option value="">{t('patient.city')}</option>{res.data?.facets.cities.map((c) => <option key={c}>{c}</option>)}</Select>
          <div className="ms-auto"><Select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)} className="w-40 h-8 text-[13px]"><option value="name">{t('directory.sort.name')}</option><option value="recent">{t('directory.sort.recent')}</option><option value="age">{t('directory.sort.age')}</option></Select></div>
        </div>
        {res.isError ? <div className="p-5"><ErrorState error={res.error} onRetry={() => res.refetch()} /></div> : (
          <DataTable rows={res.data?.items ?? []} loading={res.isLoading} rowKey={(r) => r.id} onRowClick={(r) => nav(`/patients/${r.id}`)}
            empty={<EmptyState icon={<UsersRound className="h-8 w-8" />} title={t('directory.none')} hint={t('directory.noneHint')} />}
            columns={[
              { key: 'p', header: t('nav.patients'), cell: (r) => <div className="flex items-center gap-3"><Avatar initials={r.photoInitials} size={32} tone={r.sex === 'FEMALE' ? 'blue' : 'teal'} /><div><div className="font-medium">{r.firstName} {r.lastName}</div><div className="text-[12px] text-ink-500 num">{displayMedicalId(r.medicalId)}</div></div></div> },
              { key: 'a', header: t('directory.ageSex'), cell: (r) => <span className="num">{ageFrom(r.dateOfBirth)} · {r.sex === 'FEMALE' ? 'F' : r.sex === 'MALE' ? 'M' : '—'}</span> },
              { key: 'c', header: t('patient.city'), cell: (r) => r.city ?? '—' },
              { key: 'ins', header: t('directory.coverage'), cell: (r) => <span className="text-ink-700">{r.insuranceProvider ?? '—'}</span> },
              { key: 'h', header: t('directory.stay'), cell: (r) => r.admission ? <Badge tone="teal">{r.admission.department}{r.admission.bed ? ` · ${r.admission.bed}` : ''}</Badge> : <span className="text-ink-400 text-[12.5px]">{t('directory.outpatient')}</span> },
              { key: 'lv', header: t('directory.lastVisit'), cell: (r) => <span className="num text-ink-700">{r.lastVisit ? d(r.lastVisit) : '—'}</span> },
              { key: 'nx', header: t('appointments.next'), cell: (r) => <span className="num text-ink-700">{r.nextAppointment ? d(r.nextAppointment) : '—'}</span> },
              { key: 'f', header: '', align: 'end', cell: (r) => <span className="inline-flex items-center gap-2">{!!r.highAlerts && <span title={t('patient.criticalAlerts')} className="inline-flex items-center gap-1 text-crit-700 text-[12px] font-semibold"><AlertTriangle className="h-3.5 w-3.5" />{r.highAlerts}</span>}{r.hasActiveCard && <CreditCard className="h-3.5 w-3.5 text-ink-400" aria-label={t('mobile.nfcCard')} />}</span> },
            ]} />
        )}
        {res.data && res.data.total > 0 && <Pagination page={res.data.page} pageSize={res.data.pageSize} total={res.data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
