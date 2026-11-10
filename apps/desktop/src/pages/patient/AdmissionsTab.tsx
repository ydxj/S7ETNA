import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BedDouble, FileSignature } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, Dialog, EmptyState, ErrorState, Field, Spinner, Textarea, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';

interface Adm {
  id: string; status: string; admittedAt: string; dischargedAt: string | null; hospital: { name: string; city: string }; department: string; attending: string; bed: string | null; reason: string | null;
  discharge: { treatmentSummary: string; recommendations: string; followUp: string | null; dietaryInstructions: string | null } | null;
}

export function AdmissionsTab({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const canSummary = useCan('encounter.create');
  const [summaryFor, setSummaryFor] = useState<Adm | null>(null);
  const q = useQuery({ queryKey: ['patient', patientId, 'admissions'], queryFn: () => api().get<Adm[]>(`/patients/${patientId}/admissions`) });
  return (
    <Card title={t('patient.hospitalizations')} padded={false}>
      {q.isLoading ? <Spinner /> : q.isError ? <div className="p-4"><ErrorState error={q.error} /></div> : !q.data?.length ? <EmptyState icon={<BedDouble className="h-8 w-8" />} title={t('common.empty')} /> : (
        <ul className="divide-y divide-ink-100">
          {q.data.map((a) => (
            <li key={a.id} className="px-5 py-4">
              <div className="flex justify-between gap-3">
                <div>
                  <div className="font-medium">{a.hospital?.name} · {a.department}{a.bed ? ` · ${a.bed}` : ''}</div>
                  <div className="text-xs text-ink-500 num">{dt(a.admittedAt)}{a.dischargedAt ? ` → ${dt(a.dischargedAt)}` : ''} · {a.attending}</div>
                  {a.reason && <div className="text-sm text-ink-700 mt-1">{t('admissions.reason')}: {a.reason}</div>}
                </div>
                <div className="flex items-start gap-2">
                  <Badge tone={a.status === 'ADMITTED' ? 'teal' : 'neutral'}>{a.status}</Badge>
                  {canSummary && a.status === 'ADMITTED' && <Button size="sm" variant="secondary" icon={<FileSignature className="h-4 w-4" />} onClick={() => setSummaryFor(a)}>{t('admissions.summary')}</Button>}
                </div>
              </div>
              {a.discharge && (
                <div className="mt-3 rounded-md bg-canvas border border-ink-100 p-3 text-sm space-y-1">
                  <p><span className="text-ink-500">{t('admissions.treatmentSummary')}:</span> {a.discharge.treatmentSummary}</p>
                  <p><span className="text-ink-500">{t('admissions.recommendations')}:</span> {a.discharge.recommendations}</p>
                  {a.discharge.followUp && <p><span className="text-ink-500">{t('clinical.followUp')}:</span> {a.discharge.followUp}</p>}
                  {a.discharge.dietaryInstructions && <p><span className="text-ink-500">{t('clinical.dietary')}:</span> {a.discharge.dietaryInstructions}</p>}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {summaryFor && <DischargeSummaryDialog adm={summaryFor} patientId={patientId} onClose={() => setSummaryFor(null)} />}
    </Card>
  );
}

function DischargeSummaryDialog({ adm, patientId, onClose }: { adm: Adm; patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [f, setF] = useState({ treatmentSummary: adm.discharge?.treatmentSummary ?? '', recommendations: adm.discharge?.recommendations ?? '', followUp: adm.discharge?.followUp ?? '', dietaryInstructions: adm.discharge?.dietaryInstructions ?? '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api().post(`/admissions/${adm.id}/discharge-summary`, { ...f, followUp: f.followUp || undefined, dietaryInstructions: f.dietaryInstructions || undefined });
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      qc.invalidateQueries({ queryKey: ['admissions'] });
      toast.ok(t('common.success'));
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} width="max-w-2xl" title={t('admissions.summary')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={f.treatmentSummary.trim().length < 3 || f.recommendations.trim().length < 3} onClick={save}>{t('common.save')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('admissions.treatmentSummary')} required><Textarea rows={4} value={f.treatmentSummary} onChange={(e) => setF({ ...f, treatmentSummary: e.target.value })} /></Field>
        <Field label={t('admissions.recommendations')} required><Textarea rows={3} value={f.recommendations} onChange={(e) => setF({ ...f, recommendations: e.target.value })} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('clinical.followUp')}><Textarea rows={2} value={f.followUp} onChange={(e) => setF({ ...f, followUp: e.target.value })} /></Field>
          <Field label={t('clinical.dietary')}><Textarea rows={2} value={f.dietaryInstructions} onChange={(e) => setF({ ...f, dietaryInstructions: e.target.value })} /></Field>
        </div>
      </div>
    </Dialog>
  );
}
