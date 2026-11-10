import type { PatientIdentity } from '@s7etna/shared-types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Stethoscope } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar, DataTable, Pagination } from '@/components/data';
import { Badge, Card, EmptyState, ErrorState, PageHeader } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

interface Row { id: string; startedAt: string; status: string; type: string; chiefComplaint: string; diagnosis: string | null; patient: PatientIdentity }

/** Doctor's consultation history (own encounters, newest first, paginated). */
export function ConsultationsPage() {
  const { t, dt } = useI18n();
  const nav = useNavigate();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['my-consultations', page], placeholderData: keepPreviousData, queryFn: () => api().get<{ items: Row[]; total: number; page: number; pageSize: number }>('/workspace/consultations', { page, pageSize: 20 }) });
  return (
    <>
      <PageHeader title={t('nav.consultations')} subtitle={t('consult.subtitle')} />
      {q.isError ? <ErrorState error={q.error} /> : (
        <Card padded={false}>
          <DataTable rows={q.data?.items ?? []} loading={q.isLoading} rowKey={(r) => r.id} onRowClick={(r) => nav(`/patients/${r.patient.id}?tab=consultations`)}
            empty={<EmptyState icon={<Stethoscope className="h-8 w-8" />} title={t('common.empty')} />}
            columns={[
              { key: 'd', header: t('common.date'), width: '170px', cell: (r) => <span className="num text-ink-700">{dt(r.startedAt)}</span> },
              { key: 'p', header: t('nav.patients'), cell: (r) => <span className="flex items-center gap-2.5"><Avatar initials={r.patient.photoInitials} size={28} /><span className="font-medium">{r.patient.firstName} {r.patient.lastName}</span></span> },
              { key: 'c', header: t('clinical.chiefComplaint'), cell: (r) => r.chiefComplaint },
              { key: 'dx', header: t('clinical.diagnosis'), cell: (r) => r.diagnosis ?? <span className="text-ink-400">—</span> },
              { key: 's', header: t('common.status'), cell: (r) => <Badge tone={r.status === 'IN_PROGRESS' ? 'teal' : 'ok'}>{r.status === 'IN_PROGRESS' ? t('clinical.inProgress') : t('clinical.completed')}</Badge> },
            ]} />
          {q.data && q.data.total > 0 && <Pagination page={q.data.page} pageSize={q.data.pageSize} total={q.data.total} onPage={setPage} />}
        </Card>
      )}
      <p className="mt-3 text-[12.5px] text-ink-500">{t('consult.hint')}</p>
    </>
  );
}
