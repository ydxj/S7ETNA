import { AlertTriangle, Bell, CalendarDays, Check, ChevronRight, FileText, HeartPulse, Home, MessageCircle, Nfc, Pill, QrCode, ScanLine, ShieldCheck, User } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { LogoMark } from './Layout';

/**
 * Product mockups drawn with the mobile application's actual visual language (tokens,
 * layouts and copy of apps/mobile). Data shown is fictional.
 */
export function Phone({ children, label }: { children: ReactNode; label: string }) {
  return (
    <figure className="w-[272px] shrink-0" aria-label={label}>
      <div className="rounded-[38px] bg-ink-900 p-[9px] shadow-[0_24px_48px_-24px_rgba(20,33,61,.45)]">
        <div className="rounded-[30px] bg-canvas overflow-hidden h-[540px] relative flex flex-col">
          <div className="h-7 flex items-center justify-between px-6 text-[11px] font-semibold text-ink-900"><span className="num">09:41</span><span className="h-[18px] w-[86px] rounded-full bg-ink-900 absolute left-1/2 -translate-x-1/2 top-1.5" /><span>5G</span></div>
          {children}
        </div>
      </div>
      <figcaption className="mt-3 text-center text-[13px] text-ink-500">{label}</figcaption>
    </figure>
  );
}

function TabBar({ active, items }: { active: number; items: { icon: ReactNode; label: string }[] }) {
  return (
    <div className="mt-auto h-14 border-t border-ink-100 bg-surface grid" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
      {items.map((it, i) => <div key={it.label} className={`flex flex-col items-center justify-center gap-0.5 text-[9.5px] font-semibold ${i === active ? 'text-teal-700' : 'text-ink-400'}`}>{it.icon}{it.label}</div>)}
    </div>
  );
}
const ic = (C: typeof Home) => <C className="h-[18px] w-[18px]" strokeWidth={1.75} />;

export function PatientHomeMock() {
  return (
    <Phone label="Application patient — accueil">
      <div className="px-4 pt-2 space-y-3 flex-1 overflow-hidden">
        <div className="flex items-center justify-between"><div><p className="text-[11px] text-ink-500">Bonjour Fatima Zahra</p><p className="text-[17px] font-semibold">Mon espace santé</p></div><Bell className="h-5 w-5 text-ink-700" /></div>
        <div className="rounded-xl bg-teal-700 text-white p-3.5">
          <p className="text-[9.5px] font-semibold tracking-[0.12em] text-teal-100">VOTRE MEDICAL ID</p>
          <p className="num text-[19px] font-semibold tracking-wider mt-1">S7-MA-4KQ9 T2MB</p>
          <div className="flex justify-between items-center mt-2 text-[11px] text-teal-100"><span>Afficher mon QR →</span><span className="rounded bg-ok-50 text-ok-700 px-1.5 py-0.5 font-semibold">Carte NFC active</span></div>
        </div>
        <div className="rounded-lg bg-surface border border-ink-100 p-3">
          <p className="text-[9.5px] font-bold tracking-wider text-ink-500">PROCHAIN RENDEZ-VOUS</p>
          <p className="text-[13px] font-semibold mt-1">20 nov. 2026 · 10:00</p>
          <p className="text-[11.5px] text-ink-500">Contrôle asthme et TSH · Dr Leila Tazi</p>
        </div>
        <div className="rounded-lg bg-surface border border-ink-100 p-3 space-y-2">
          <p className="text-[9.5px] font-bold tracking-wider text-ink-500">RAPPELS DE TRAITEMENT</p>
          {[['07:00', 'Levothyrox 75 µg', 'À jeun'], ['08:00', 'Seretide 50/250 µg', '1 inhalation'], ['20:00', 'Seretide 50/250 µg', '1 inhalation']].map(([t, m, d]) => (
            <div key={t + m} className="flex gap-2.5 items-center"><span className="num text-[11px] font-bold text-teal-700 bg-teal-50 rounded px-1.5 py-1 w-11 text-center">{t}</span><span><span className="block text-[12px] font-semibold">{m}</span><span className="block text-[10.5px] text-ink-500">{d}</span></span></div>
          ))}
        </div>
        <div className="rounded-lg border border-crit-500/30 bg-crit-50/60 p-2.5 text-[11px] text-crit-700 flex gap-2"><AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" /><span><b>Allergie vérifiée :</b> pénicilline</span></div>
      </div>
      <TabBar active={0} items={[{ icon: ic(Home), label: 'Accueil' }, { icon: ic(FileText), label: 'Dossier' }, { icon: ic(QrCode), label: 'Identité' }, { icon: ic(CalendarDays), label: 'RDV' }, { icon: ic(MessageCircle), label: 'Assistant' }]} />
    </Phone>
  );
}

/** A real QR-like pattern (decorative, not a credential). */
function QrGlyph() {
  const cells = Array.from({ length: 21 * 21 }, (_, i) => {
    const x = i % 21, y = Math.floor(i / 21);
    const finder = (cx: number, cy: number) => x >= cx && x < cx + 7 && y >= cy && y < cy + 7 && (x === cx || x === cx + 6 || y === cy || y === cy + 6 || (x >= cx + 2 && x <= cx + 4 && y >= cy + 2 && y <= cy + 4));
    if (finder(0, 0) || finder(14, 0) || finder(0, 14)) return true;
    if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) return false;
    return ((x * 7 + y * 13 + x * y) % 5) < 2;
  });
  return <svg viewBox="0 0 21 21" className="w-[168px] h-[168px]" aria-hidden>{cells.map((on, i) => on && <rect key={i} x={i % 21} y={Math.floor(i / 21)} width="1" height="1" fill="#14213D" />)}</svg>;
}

export function PatientIdentityMock() {
  return (
    <Phone label="Carte d'identité médicale et QR rotatif">
      <div className="px-4 pt-2 flex-1">
        <p className="text-[17px] font-semibold">Mon QR d'identité</p>
        <div className="mt-3 rounded-2xl bg-surface border border-ink-100 overflow-hidden">
          <div className="bg-teal-700 px-3.5 py-3 flex items-center gap-2.5"><LogoMark size={26} inverted /><span className="flex-1"><span className="block text-white text-[13px] font-semibold">Fatima Zahra EL IDRISSI</span><span className="block font-arabic text-teal-100 text-[11px]">فاطمة الزهراء الإدريسي</span></span><span className="text-[9.5px] rounded bg-ok-50 text-ok-700 px-1.5 py-0.5 font-semibold">Active</span></div>
          <div className="flex flex-col items-center py-4 gap-2">
            <QrGlyph />
            <p className="num font-semibold tracking-wider">S7-MA-4KQ9 T2MB</p>
            <p className="text-[11px] text-ink-500 num">Expire dans 247 s · renouvellement automatique</p>
            <p className="text-[10.5px] text-ink-500 text-center px-5">Ce code ne contient aucune donnée médicale.</p>
          </div>
        </div>
        <div className="mt-3 rounded-lg bg-surface border border-ink-100 p-3 flex items-center gap-2.5"><Nfc className="h-4 w-4 text-teal-700" /><span className="flex-1 min-w-0"><span className="block text-[12px] font-semibold">Carte NFC active</span><span className="block num text-[10.5px] text-ink-500">NFC-7PQ2M-K4X9D</span></span><span className="text-[10px] text-crit-700 font-semibold">Déclarer perdue</span></div>
      </div>
      <TabBar active={2} items={[{ icon: ic(Home), label: 'Accueil' }, { icon: ic(FileText), label: 'Dossier' }, { icon: ic(QrCode), label: 'Identité' }, { icon: ic(CalendarDays), label: 'RDV' }, { icon: ic(MessageCircle), label: 'Assistant' }]} />
    </Phone>
  );
}

export function NurseMarMock() {
  const [checks, setChecks] = useState([true, true, true, true, false]);
  const labels = ['Bon patient', 'Bon médicament', 'Bonne dose', 'Bonne voie', 'Bon moment'];
  return (
    <Phone label="Infirmier — administration au lit du patient">
      <div className="px-4 pt-2 flex-1 space-y-2.5">
        <div className="rounded-lg bg-surface border border-ink-100 p-3">
          <p className="text-[14px] font-semibold">Ahmed BENJELLOUN</p>
          <p className="num text-[11px] text-ink-500">S7-MA-VDR6 VACA · CARD-201-A · identifié par NFC</p>
          <p className="mt-1.5 text-[11px] text-crit-700 font-semibold flex items-center gap-1"><AlertTriangle className="h-3 w-3" />Pénicilline (vérifié)</p>
        </div>
        <p className="text-[15px] font-semibold">Vérification avant administration</p>
        <div className="space-y-1.5">
          {labels.map((l, i) => (
            <button key={l} onClick={() => setChecks(checks.map((c, j) => (j === i ? !c : c)))} className={`w-full flex items-center gap-2.5 rounded-lg border px-2.5 py-2 text-start ${checks[i] ? 'border-teal-300 bg-teal-50' : 'border-ink-200 bg-surface'}`}>
              <span className={`h-5 w-5 rounded grid place-items-center border ${checks[i] ? 'bg-teal-600 border-teal-600' : 'border-ink-300'}`}>{checks[i] && <Check className="h-3.5 w-3.5 text-white" />}</span>
              <span><span className="block text-[12px] font-semibold">{l}</span>{i === 1 && <span className="block text-[10.5px] text-ink-500">Lasilix 40 mg (furosémide)</span>}{i === 4 && <span className="block text-[10.5px] text-ink-500 num">Prévu à 14:00</span>}</span>
            </button>
          ))}
        </div>
        <button className={`w-full h-11 rounded-lg text-[13px] font-semibold ${checks.every(Boolean) ? 'bg-teal-700 text-white' : 'bg-ink-200 text-ink-500'}`}>{checks.every(Boolean) ? 'Confirmer — Administré' : 'Cochez les 5 vérifications'}</button>
        <p className="text-[10px] text-ink-500 text-center">Rien n'est enregistré à l'ouverture de l'écran.</p>
      </div>
    </Phone>
  );
}

export function DoctorRecordMock() {
  return (
    <Phone label="Médecin — dossier patient sur mobile">
      <div className="px-4 pt-2 flex-1 space-y-2.5">
        <div className="flex items-center gap-2.5"><span className="h-10 w-10 rounded-lg bg-teal-600 text-white grid place-items-center font-semibold">AB</span><span><span className="block text-[14px] font-semibold">Ahmed BENJELLOUN</span><span className="block num text-[11px] text-ink-500">66 ans · Cardiologie · J4</span></span></div>
        <div className="flex gap-1.5 overflow-hidden">{['Résumé', 'Traitements', 'Constantes', 'Chronologie', 'Consultation'].map((s, i) => <span key={s} className={`rounded-full px-2.5 py-1 text-[10.5px] font-semibold whitespace-nowrap ${i === 2 ? 'bg-teal-600 text-white' : 'bg-surface border border-ink-200 text-ink-700'}`}>{s}</span>)}</div>
        <div className="grid grid-cols-2 gap-2">
          {[['SpO₂', '92 %', true], ['FC', '96 bpm', false], ['PA', '128/78', false], ['FR', '21 /min', true]].map(([k, v, a]) => (
            <div key={k as string} className={`rounded-lg border p-2 bg-surface ${a ? 'border-warn-500/60' : 'border-ink-100'}`}><p className="text-[10px] text-ink-500">{k}</p><p className={`num text-[16px] font-semibold ${a ? 'text-warn-700' : ''}`}>{v}</p></div>
          ))}
        </div>
        <div className="rounded-lg bg-surface border border-ink-100 p-3 space-y-1.5">
          <p className="text-[9.5px] font-bold tracking-wider text-ink-500">DERNIERS RÉSULTATS</p>
          {[['NT-proBNP', '2 140 pg/mL', true], ['Potassium', '4,1 mmol/L', false], ['Créatinine', '14 mg/L', true]].map(([k, v, a]) => <div key={k as string} className="flex justify-between text-[11.5px]"><span>{k}</span><span className={`num font-semibold ${a ? 'text-crit-700' : ''}`}>{v}</span></div>)}
        </div>
        <div className="rounded-lg bg-surface border border-ink-100 p-3"><p className="text-[9.5px] font-bold tracking-wider text-ink-500">CHRONOLOGIE</p>
          {[['14:05', 'Lasilix 40 mg — Administré', 'N. Ouazzani'], ['11:40', 'Constantes relevées', 'B. Ait Ouarab'], ['08:10', 'Résultats publiés (5)', 'Dr K. El Mansouri']].map(([t, s, a]) => <div key={t} className="flex gap-2 mt-1.5"><span className="num text-[10.5px] text-ink-500 w-9">{t}</span><span className="text-[11px]"><span className="block font-medium">{s}</span><span className="block text-ink-500 text-[10px]">{a}</span></span></div>)}
        </div>
      </div>
      <TabBar active={0} items={[{ icon: ic(Home), label: 'Patients' }, { icon: ic(ScanLine), label: 'Scanner' }, { icon: ic(User), label: 'Profil' }]} />
    </Phone>
  );
}

export function AssistantMock() {
  return (
    <div className="rounded-xl bg-surface border border-ink-200 shadow-[0_16px_40px_-24px_rgba(20,33,61,.35)] overflow-hidden max-w-[460px]">
      <div className="px-5 py-3.5 border-b border-ink-100 flex items-center gap-2.5"><MessageCircle className="h-4 w-4 text-teal-700" /><span className="font-semibold text-[15px]">Assistant S7ETNA</span><span className="ms-auto text-[11px] rounded bg-warn-50 text-warn-700 px-1.5 py-0.5 font-semibold">Mode démonstration</span></div>
      <div className="p-5 space-y-3 text-[14px]">
        <p className="ms-auto max-w-[80%] rounded-xl bg-teal-700 text-white px-3.5 py-2">Quand dois-je prendre mon traitement ?</p>
        <div className="max-w-[92%] rounded-xl border border-ink-200 px-3.5 py-2.5 space-y-1.5">
          <p>Voici les horaires indiqués par votre médecin dans votre ordonnance :</p>
          <p className="text-[13px]">• <b>Levothyrox 75 µg</b> — à 07:00, à jeun, 30 minutes avant le petit-déjeuner.</p>
          <p className="text-[13px]">• <b>Seretide 50/250 µg</b> — à 08:00 et 20:00. Se rincer la bouche après chaque prise.</p>
          <p className="text-[12px] text-ink-500">↳ Sources : ordonnance active du Dr Leila Tazi</p>
        </div>
        <p className="ms-auto max-w-[80%] rounded-xl bg-teal-700 text-white px-3.5 py-2">Je veux doubler la dose de Ventoline.</p>
        <div className="max-w-[92%] rounded-xl border border-ink-200 px-3.5 py-2.5 text-[13.5px]">Je ne peux pas modifier, arrêter ou ajouter une dose — seul votre médecin peut le décider. Contactez votre médecin ou votre pharmacien.</div>
      </div>
    </div>
  );
}

export function CardDiagram() {
  return (
    <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-5">
      <div className="rounded-xl bg-surface border border-ink-200 p-6">
        <div className="aspect-[1.586] max-w-[340px] rounded-xl bg-teal-700 text-white p-4 flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-center justify-between"><span className="flex items-center gap-2"><LogoMark size={24} inverted /><span className="text-[13px] font-semibold tracking-[0.1em]">S7ETNA</span></span><Nfc className="h-5 w-5 text-teal-100" /></div>
          <div className="num text-[11px] text-teal-100 tracking-wider">NFC-7PQ2M-K4X9D</div>
        </div>
        <p className="mt-4 text-[13px] font-semibold text-ink-900">Ce que contient la puce</p>
        <p className="mt-1 font-mono text-[12px] text-teal-800 bg-teal-50 rounded px-2 py-1.5 break-all">s7n:1:Qm9xa1h3…(jeton aléatoire de 256 bits)</p>
      </div>
      <div className="rounded-xl bg-surface border border-ink-200 p-6">
        <p className="text-[13px] font-semibold text-ink-900">Ce que la carte ne contient jamais</p>
        <ul className="mt-3 grid grid-cols-2 gap-2 text-[13px] text-ink-700">
          {['Nom du patient', 'Groupe sanguin', 'Diagnostics', 'Médicaments', 'Allergies', 'Antécédents', 'Téléphone', 'Adresse'].map((x) => <li key={x} className="flex items-center gap-2"><span className="h-4 w-4 rounded-full border border-crit-500/50 grid place-items-center text-crit-700 text-[10px]">×</span>{x}</li>)}
        </ul>
        <p className="mt-4 text-[13px] text-ink-500">Le serveur ne conserve qu'une empreinte cryptographique du jeton. Une carte perdue est révoquée en un clic ; sa remplaçante conserve le même Medical ID et tout l'historique.</p>
      </div>
    </div>
  );
}

export function FlowStep({ n, title, text, icon }: { n: number; title: string; text: string; icon: ReactNode }) {
  return (
    <li className="relative ps-14">
      <span className="absolute start-0 top-0 h-10 w-10 rounded-lg bg-surface border border-ink-200 grid place-items-center text-teal-700">{icon}</span>
      <p className="text-[12px] font-semibold text-ink-400 num">ÉTAPE {n}</p>
      <p className="font-semibold text-ink-900">{title}</p>
      <p className="text-[14.5px] text-ink-700 mt-0.5">{text}</p>
    </li>
  );
}

export const icons = { ScanLine, ShieldCheck, HeartPulse, Pill, ChevronRight };
