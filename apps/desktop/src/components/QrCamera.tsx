import jsQR from 'jsqr';
import { CameraOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/lib/i18n';

/** Webcam QR scanning with jsQR (runs locally; frames never leave the device). */
export function QrCamera({ onScan, active }: { onScan(payload: string): void; active: boolean }) {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);
  const cb = useRef(onScan);
  cb.current = onScan;

  useEffect(() => {
    if (!active) return;
    let stream: MediaStream | null = null;
    let raf = 0;
    let lastHit = '';
    let stopped = false;
    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1280, height: 720 } });
        if (stopped || !video.current) return;
        video.current.srcObject = stream;
        await video.current.play();
        const tick = () => {
          const v = video.current;
          const c = canvas.current;
          if (v && c && v.readyState === v.HAVE_ENOUGH_DATA) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
            const ctx = c.getContext('2d', { willReadFrequently: true })!;
            ctx.drawImage(v, 0, 0, c.width, c.height);
            const img = ctx.getImageData(0, 0, c.width, c.height);
            const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
            if (code?.data && code.data !== lastHit && /^s7[nq]:1:/.test(code.data)) {
              lastHit = code.data;
              cb.current(code.data);
            }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        setError(t('identify.cameraDenied'));
      }
    })();
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [active, t]);

  if (error) return <div className="aspect-video rounded-lg bg-ink-100 grid place-items-center text-ink-500 text-sm"><span className="flex items-center gap-2"><CameraOff className="h-4 w-4" />{error}</span></div>;
  return (
    <div className="relative aspect-video rounded-lg overflow-hidden bg-ink-900">
      <video ref={video} className="w-full h-full object-cover" muted playsInline />
      <canvas ref={canvas} className="hidden" />
      <div className="absolute inset-0 grid place-items-center pointer-events-none">
        <div className="w-48 h-48 rounded-lg border-2 border-white/80 shadow-[0_0_0_9999px_rgba(20,33,61,.35)]" />
      </div>
    </div>
  );
}
