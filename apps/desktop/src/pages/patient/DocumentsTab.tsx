import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileText, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { Badge, Button, Card, Dialog, EmptyState, Field, Input, Select, Spinner, toast } from '@/components/ui';
import { api } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useCan } from '@/lib/session';

interface Doc { id: string; title: string; category: string; mimeType: string; sizeBytes: number; createdAt: string }
const CATS = ['LAB_REPORT', 'IMAGING_REPORT', 'CONSULTATION_REPORT', 'DISCHARGE_SUMMARY', 'PRESCRIPTION', 'ADMINISTRATIVE', 'OTHER'];

export function DocumentsTab({ patientId }: { patientId: string }) {
  const { t, dt } = useI18n();
  const canUpload = useCan('document.upload');
  const [open, setOpen] = useState(false);
  const q = useQuery({ queryKey: ['patient', patientId, 'documents'], queryFn: () => api().get<Doc[]>(`/patients/${patientId}/documents`) });

  const download = async (d: Doc) => {
    try {
      const res = await fetch(`${api().baseUrl}/api/v1/documents/${d.id}/download`, { headers: { Authorization: `Bearer ${api().getAccessToken()}` } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = d.title;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <Card title={t('patient.documents')} padded={false} action={canUpload && <Button size="sm" icon={<Upload className="h-4 w-4" />} onClick={() => setOpen(true)}>{t('common.add')}</Button>}>
      {q.isLoading ? <Spinner /> : !q.data?.length ? <EmptyState icon={<FileText className="h-8 w-8" />} title={t('common.empty')} hint={t('documents.fileHint')} /> : (
        <ul className="divide-y divide-ink-100">
          {q.data.map((d) => (
            <li key={d.id} className="flex items-center gap-4 px-5 py-3">
              <FileText className="h-5 w-5 text-ink-400" />
              <div className="flex-1"><div className="font-medium">{d.title}</div><div className="text-xs text-ink-500 num">{dt(d.createdAt)} · {(d.sizeBytes / 1024).toFixed(0)} Ko</div></div>
              <Badge>{d.category.replace(/_/g, ' ').toLowerCase()}</Badge>
              <Button size="sm" variant="quiet" icon={<Download className="h-4 w-4" />} onClick={() => download(d)} />
            </li>
          ))}
        </ul>
      )}
      {open && <UploadDialog patientId={patientId} onClose={() => setOpen(false)} />}
    </Card>
  );
}

function UploadDialog({ patientId, onClose }: { patientId: string; onClose(): void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('LAB_REPORT');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    const f = file.current?.files?.[0];
    if (!f) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('patientId', patientId);
      fd.append('category', category);
      fd.append('title', title);
      fd.append('file', f);
      await api().upload('/documents', fd);
      qc.invalidateQueries({ queryKey: ['patient', patientId] });
      onClose();
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={onClose} title={t('patient.documents')} footer={<><Button variant="quiet" onClick={onClose}>{t('common.cancel')}</Button><Button loading={busy} disabled={title.trim().length < 2} onClick={submit}>{t('common.submit')}</Button></>}>
      <div className="space-y-4">
        <Field label={t('admin.name')} required><Input value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label={t('clinical.category')}><Select value={category} onChange={(e) => setCategory(e.target.value)}>{CATS.map((c) => <option key={c} value={c}>{c.replace(/_/g, ' ').toLowerCase()}</option>)}</Select></Field>
        <Field label={t('documents.file')} hint={t('documents.fileHint')}><input ref={file} type="file" accept="application/pdf,image/png,image/jpeg" className="text-sm" /></Field>
      </div>
    </Dialog>
  );
}
