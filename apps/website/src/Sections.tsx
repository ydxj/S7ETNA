import {
  Activity, AlertTriangle, ArrowRight, Bell, Building2, CalendarClock, CheckCircle2, ClipboardList, Clock, Database, FileSearch, FileText,
  FlaskConical, Hospital, KeyRound, Layers, Lock, MessageCircle, MonitorSmartphone, Nfc, Pill, QrCode, ScanLine, ShieldCheck, Smartphone,
  Stethoscope, UserCheck, Users, Workflow,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Section } from './Layout';
import { AssistantMock, CardDiagram, DoctorRecordMock, FlowStep, NurseMarMock, PatientHomeMock, PatientIdentityMock } from './Mockups';

const I = (C: typeof Activity, cls = 'h-5 w-5') => <C className={cls} strokeWidth={1.75} aria-hidden />;

/* ---------------------------------------------------------------- Hero */
export function Hero() {
  return (
    <section id="top" className="bg-canvas relative overflow-hidden">
      <KhatamPattern />
      <div className="max-w-site mx-auto px-6 pt-16 pb-20 lg:pt-24 lg:pb-28 grid lg:grid-cols-[1.1fr_1fr] gap-14 items-center relative">
        <div>
          <p className="eyebrow">Plateforme de santé connectée · Maroc</p>
          <h1 className="h-display text-[42px] sm:text-[54px] leading-[1.06] mt-4">Une identité médicale.<br />Un écosystème de santé connecté.</h1>
          <p className="mt-6 text-[19px] leading-relaxed text-ink-700 max-w-xl">
            S7ETNA donne à chaque patient un Medical ID permanent et réunit son dossier médical, ses traitements et son parcours de soins
            entre l'application patient, l'application des soignants et la plateforme des établissements.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a href="#contact" className="h-12 px-5 inline-flex items-center gap-2 rounded-md bg-teal-700 text-white font-medium hover:bg-teal-800">Demander une démonstration {I(ArrowRight, 'h-4 w-4')}</a>
            <a href="#solution" className="h-12 px-5 inline-flex items-center rounded-md border border-ink-300 bg-surface text-ink-900 font-medium hover:border-teal-500">Découvrir la solution</a>
          </div>
          <dl className="mt-12 grid grid-cols-3 gap-6 max-w-lg border-t border-ink-200 pt-6">
            {[['3', 'applications reliées'], ['3', 'langues : FR · AR · EN'], ['1', 'Medical ID par patient']].map(([n, l]) => (
              <div key={l}><dt className="sr-only">{l}</dt><dd className="h-display text-[30px] num text-teal-700">{n}</dd><dd className="text-[13.5px] text-ink-500 leading-snug">{l}</dd></div>
            ))}
          </dl>
        </div>
        <div className="relative">
          <figure className="rounded-xl border border-ink-200 bg-surface p-2 shadow-[0_30px_60px_-30px_rgba(20,33,61,.35)]">
            <img src="/screens/dashboard.png" alt="Tableau de bord d'établissement de la plateforme S7ETNA (données fictives)" className="rounded-lg w-full" width={1440} height={900} />
          </figure>
          <div className="hidden sm:block absolute -bottom-12 -start-10 scale-[.62] origin-bottom-left"><PatientHomeMockSmall /></div>
        </div>
      </div>
    </section>
  );
}
function PatientHomeMockSmall() { return <PatientHomeMock />; }

function KhatamPattern() {
  return (
    <svg className="absolute inset-0 w-full h-full opacity-[0.05] pointer-events-none" aria-hidden>
      <defs>
        <pattern id="khatam" width="56" height="56" patternUnits="userSpaceOnUse">
          <path d="M28 6 L34 18 L46 12 L40 24 L52 28 L40 32 L46 44 L34 38 L28 50 L22 38 L10 44 L16 32 L4 28 L16 24 L10 12 L22 18 Z" fill="none" stroke="#14675F" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#khatam)" />
    </svg>
  );
}

/* ---------------------------------------------------------------- Problem */
export function Problem() {
  const items = [
    [FileSearch, 'Un dossier dispersé', "Comptes rendus, ordonnances et analyses restent répartis entre cabinets, cliniques, laboratoires et documents papier détenus par le patient."],
    [AlertTriangle, 'Des informations critiques introuvables', "En urgence, l'équipe soignante ne sait pas toujours quelles allergies, quels traitements en cours ou quels antécédents concernent la personne prise en charge."],
    [Workflow, 'Une coordination fragile', "Les transmissions entre accueil, médecin, infirmier et laboratoire reposent souvent sur l'oral, le papier ou des outils non reliés."],
    [Pill, 'Des traitements mal suivis', "Entre deux consultations, le patient manque d'un rappel fiable de ses prises, de ses rendez-vous et des consignes reçues."],
  ] as const;
  return (
    <Section id="probleme" eyebrow="Le constat" title="Le parcours de soins est continu. Les informations, elles, ne le sont pas." tone="white">
      <div className="grid md:grid-cols-2 gap-x-12 gap-y-10">
        {items.map(([Ic, t, d]) => (
          <div key={t} className="flex gap-4">
            <span className="h-10 w-10 shrink-0 rounded-lg bg-sand-50 text-sand-300 grid place-items-center text-ink-700">{I(Ic)}</span>
            <div><h3 className="font-semibold text-[18px]">{t}</h3><p className="mt-1.5 text-ink-700">{d}</p></div>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Solution */
export function Solution() {
  const nodes = [
    { icon: Smartphone, t: 'Application patient', d: 'Medical ID, QR, carte NFC, dossier, traitements, rendez-vous, assistant.' },
    { icon: Stethoscope, t: 'Application soignants', d: 'Médecins et infirmiers : identification, dossier, prescriptions, administrations.' },
    { icon: MonitorSmartphone, t: 'Plateforme établissement', d: 'Admissions, lits, services, laboratoire, rapports, audit.' },
  ];
  return (
    <Section id="solution" eyebrow="La solution" title="Trois applications, un seul dossier, une seule source de vérité." intro="Chaque action réalisée par un professionnel autorisé — consultation, prescription, résultat, administration — alimente immédiatement la chronologie du patient, visible par les personnes qui y ont légitimement accès.">
      <div className="grid lg:grid-cols-[1fr_auto_1fr] gap-8 items-center">
        <div className="space-y-4">{nodes.map((n) => (
          <div key={n.t} className="flex gap-4 rounded-xl border border-ink-200 bg-surface p-5">
            <span className="h-11 w-11 shrink-0 rounded-lg bg-teal-50 text-teal-700 grid place-items-center">{I(n.icon)}</span>
            <div><p className="font-semibold">{n.t}</p><p className="text-[14.5px] text-ink-700 mt-0.5">{n.d}</p></div>
          </div>
        ))}</div>
        <div className="hidden lg:flex flex-col items-center text-ink-300" aria-hidden>
          <svg width="90" height="260" viewBox="0 0 90 260"><path d="M0 40 C45 40 45 130 90 130 M0 130 H90 M0 220 C45 220 45 130 90 130" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 4" /></svg>
        </div>
        <div className="rounded-xl bg-teal-800 text-white p-7">
          <span className="h-11 w-11 rounded-lg bg-white/10 grid place-items-center">{I(Database)}</span>
          <p className="mt-4 h-display !text-white text-[24px]">Le dossier médical unifié</p>
          <ul className="mt-4 space-y-2.5 text-teal-50 text-[15px]">
            {['Medical ID permanent : S7-MA-XXXX XXXX', 'Allergies vérifiées et déclarées, distinguées', 'Traitements actifs et historique', 'Résultats de laboratoire et documents', "Séjours, constantes et soins infirmiers", "Journal d'accès inaltérable"].map((x) => <li key={x} className="flex gap-2.5">{I(CheckCircle2, 'h-[18px] w-[18px] mt-0.5 shrink-0 text-teal-200')}{x}</li>)}
          </ul>
        </div>
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Patient app */
export function PatientApp() {
  return (
    <Section id="applications" eyebrow="Application patient" title="Votre santé, dans votre poche — et sous votre contrôle." tone="white">
      <div className="grid lg:grid-cols-[1fr_auto] gap-12 items-start">
        <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-6">
          {[
            [QrCode, 'Medical ID et QR rotatif', "Un code renouvelé toutes les 5 minutes, qui ne contient aucune donnée médicale."],
            [Nfc, 'Carte NFC', "Activation, suspension et déclaration de perte depuis l'application."],
            [FileText, 'Dossier et documents', 'Antécédents, allergies, ordonnances, comptes rendus et résultats.'],
            [Bell, 'Rappels de traitement', 'Horaires de prise issus des ordonnances, sans ressaisie.'],
            [CalendarClock, 'Rendez-vous', 'Prochains rendez-vous, historique et demandes.'],
            [KeyRound, 'Contrôle des accès', "Consultez qui a accédé à votre dossier, quand et à quel titre."],
            [MessageCircle, 'Assistant', 'Explications de termes et de documents, sans diagnostic.'],
            [Lock, 'Sécurité', "Verrouillage biométrique, sessions actives, captures d'écran bloquées."],
          ].map(([Ic, t, d]) => <Feature key={t as string} icon={Ic as typeof Activity} title={t as string} text={d as string} />)}
        </ul>
        <div className="flex gap-6 justify-center"><PatientIdentityMock /></div>
      </div>
    </Section>
  );
}

function Feature({ icon, title, text }: { icon: typeof Activity; title: string; text: string }) {
  return (
    <li className="flex gap-3.5">
      <span className="h-9 w-9 shrink-0 rounded-md bg-teal-50 text-teal-700 grid place-items-center">{I(icon, 'h-[18px] w-[18px]')}</span>
      <div><p className="font-semibold">{title}</p><p className="text-[14.5px] text-ink-700 mt-0.5">{text}</p></div>
    </li>
  );
}

/* ---------------------------------------------------------------- Professional app */
export function ProfessionalApp() {
  const [role, setRole] = useState<'doctor' | 'nurse'>('doctor');
  return (
    <Section id="soignants" eyebrow="Application soignants" title="La même application, deux métiers distincts." intro="L'interface s'adapte au rôle vérifié du professionnel. Le médecin et l'infirmier ne voient ni les mêmes écrans, ni les mêmes actions.">
      <div role="tablist" aria-label="Rôle" className="inline-flex rounded-lg border border-ink-200 bg-surface p-1 mb-10">
        {(['doctor', 'nurse'] as const).map((r) => (
          <button key={r} role="tab" aria-selected={role === r} onClick={() => setRole(r)} className={`h-10 px-5 rounded-md text-[14.5px] font-medium ${role === r ? 'bg-teal-700 text-white' : 'text-ink-700 hover:text-teal-700'}`}>
            {r === 'doctor' ? 'Médecin' : 'Infirmier·ère'}
          </button>
        ))}
      </div>
      <div className="grid lg:grid-cols-[auto_1fr] gap-14 items-start">
        <div className="flex justify-center">{role === 'doctor' ? <DoctorRecordMock /> : <NurseMarMock />}</div>
        {role === 'doctor' ? (
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-6 content-start">
            <Feature icon={CalendarClock} title="Agenda du jour" text="Consultations planifiées, patients hospitalisés suivis et résultats à valider." />
            <Feature icon={ScanLine} title="Identification NFC ou QR" text="Retrouver le bon patient en quelques secondes, avec vérification de l'accès." />
            <Feature icon={ClipboardList} title="Consultation structurée" text="Motif, examen, diagnostic, conduite à tenir, puis signature." />
            <Feature icon={Pill} title="Prescription sécurisée" text="Alerte immédiate en cas d'allergie connue ; justification obligatoire pour passer outre." />
            <Feature icon={FlaskConical} title="Demandes d'examens" text="Prescription d'analyses suivie jusqu'à la publication du résultat." />
            <Feature icon={Activity} title="Constantes et tendances" text="Valeurs anormales signalées, tendances visibles sur plusieurs jours." />
          </ul>
        ) : (
          <ul className="grid sm:grid-cols-2 gap-x-8 gap-y-6 content-start">
            <Feature icon={Users} title="Patients assignés" text="Le service et les lits dont l'infirmier a la charge pendant sa garde." />
            <Feature icon={Clock} title="Plan de soins" text="Doses à venir, en retard ou manquées, triées par urgence." />
            <Feature icon={UserCheck} title="Cinq vérifications" text="Bon patient, bon médicament, bonne dose, bonne voie, bon moment — avant chaque administration." />
            <Feature icon={AlertTriangle} title="Refus et retards motivés" text="Une dose non donnée est enregistrée avec son motif, jamais ignorée." />
            <Feature icon={Activity} title="Constantes" text="Saisie guidée avec contrôle des valeurs aberrantes." />
            <Feature icon={FileText} title="Transmissions" text="Observations infirmières horodatées et visibles par l'équipe." />
          </ul>
        )}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Desktop platform */
export function Platform() {
  const shots = [
    { src: '/screens/dashboard.png', t: "Pilotage de l'établissement", d: 'Occupation des lits, activité de consultation, administrations et alertes opérationnelles, calculées sur les données réelles de la base.' },
    { src: '/screens/patient.png', t: 'Dossier patient', d: 'Bandeau d’identité, allergies, traitements actifs, constantes et tendances, résultats et chronologie complète.' },
    { src: '/screens/nursing.png', t: 'Poste de soins infirmiers', d: 'Tâches dérivées du plan de soins : doses, constantes en retard, prélèvements, transmissions.' },
    { src: '/screens/patients.png', t: 'Annuaire des patients', d: 'Recherche, filtres par service, statut, âge et ville, pagination côté serveur.' },
  ];
  const [i, setI] = useState(0);
  return (
    <Section id="plateforme" eyebrow="Plateforme établissement" title="Un poste de travail pensé pour l'hôpital." intro="Application de bureau Windows pour l'accueil, les services de soins, le laboratoire et la direction. Les captures ci-dessous proviennent de la plateforme en fonctionnement, avec des données de démonstration fictives." tone="white">
      <div className="grid lg:grid-cols-[300px_1fr] gap-8 items-start">
        <div role="tablist" aria-label="Écrans" className="flex lg:flex-col gap-2 overflow-x-auto">
          {shots.map((s, k) => (
            <button key={s.t} role="tab" aria-selected={i === k} onClick={() => setI(k)} className={`text-start rounded-lg border p-4 min-w-[220px] ${i === k ? 'border-teal-500 bg-teal-50/60' : 'border-ink-200 bg-surface hover:border-ink-300'}`}>
              <p className="font-semibold">{s.t}</p>
              <p className="text-[13.5px] text-ink-700 mt-1 leading-snug">{s.d}</p>
            </button>
          ))}
        </div>
        <figure className="rounded-xl border border-ink-200 bg-ink-100 p-2">
          <img src={shots[i]!.src} alt={`${shots[i]!.t} — capture de la plateforme S7ETNA (données fictives)`} className="rounded-lg w-full" width={1440} height={900} loading="lazy" />
        </figure>
      </div>
      <div className="mt-12 grid sm:grid-cols-3 lg:grid-cols-6 gap-3 text-[14px]">
        {[[Hospital, 'Admissions et lits'], [Layers, 'Services et chambres'], [FlaskConical, 'Laboratoire'], [Pill, 'Plan d’administration'], [Building2, 'Rapports'], [ShieldCheck, "Journal d'audit"]].map(([Ic, l]) => (
          <div key={l as string} className="flex items-center gap-2.5 rounded-lg border border-ink-200 px-3 py-2.5 bg-canvas">{I(Ic as typeof Activity, 'h-4 w-4 text-teal-700')}{l as string}</div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Identification */
export function Identification() {
  return (
    <Section id="identification" eyebrow="Identification NFC et QR" title="Identifier n'est pas autoriser." intro="La carte NFC et le QR code servent uniquement à retrouver le bon patient. L'accès au dossier est ensuite décidé par le serveur, selon le rôle du professionnel, sa relation de soins avec le patient et l'établissement.">
      <div className="grid lg:grid-cols-2 gap-14">
        <ol className="space-y-7">
          <FlowStep n={1} icon={I(Nfc)} title="Le patient présente sa carte ou son QR" text="Le QR est renouvelé toutes les 5 minutes. La carte contient un jeton aléatoire, sans aucune donnée personnelle." />
          <FlowStep n={2} icon={I(ScanLine)} title="Le soignant scanne depuis l'application" text="Téléphone NFC, caméra, ou lecteur de bureau. Le jeton est vérifié par le serveur." />
          <FlowStep n={3} icon={I(ShieldCheck)} title="Le serveur décide de l'accès" text="Relation de soins, consentement réseau, autorisation explicite du patient ou accès d'urgence justifié." />
          <FlowStep n={4} icon={I(FileText)} title="L'accès est tracé" text="Chaque consultation du dossier est inscrite dans un journal chaîné, visible par le patient." />
        </ol>
        <CardDiagram />
      </div>
      <p className="mt-10 text-[14px] text-ink-500 max-w-3xl">Dans l'environnement de démonstration, la lecture NFC peut être simulée ; l'interface l'indique alors explicitement par la mention « Simulation ». La lecture réelle nécessite un appareil compatible NFC.</p>
    </Section>
  );
}

/* ---------------------------------------------------------------- Centralization (timeline) */
export function Centralization() {
  const ev = [
    ['Aujourd’hui 14:05', 'Médicament administré', 'Lasilix 40 mg IV · N. Ouazzani, infirmière', Pill],
    ['Aujourd’hui 11:40', 'Constantes relevées', 'SpO₂ 92 % · FC 96 · PA 128/78', Activity],
    ['Aujourd’hui 08:10', 'Résultats publiés', 'NT-proBNP, ionogramme, créatinine · Laboratoire CHU', FlaskConical],
    ['Hier 16:30', 'Prescription', 'Furosémide, bisoprolol, ramipril · Dr K. El Mansouri', ClipboardList],
    ['Il y a 4 jours', 'Admission', 'Cardiologie · chambre 201, lit A', Hospital],
  ] as const;
  return (
    <Section id="dossier" eyebrow="Dossier centralisé" title="Une chronologie unique, alimentée par chaque acte de soin." tone="white">
      <div className="grid lg:grid-cols-[1fr_1.1fr] gap-14 items-start">
        <div className="space-y-5 text-[16.5px] text-ink-700">
          <p>Consultations, diagnostics, prescriptions, administrations, résultats, documents, admissions et sorties : tout événement clinique est inscrit au moment où il se produit, avec son auteur et son établissement.</p>
          <p>Les informations déclarées par le patient restent distinguées des informations vérifiées par un professionnel. Rien n'est fusionné silencieusement.</p>
          <div className="flex flex-wrap gap-2 pt-2">
            {['Clinique', 'Médicaments', 'Laboratoire', 'Soins infirmiers', 'Séjours'].map((c) => <span key={c} className="rounded-full border border-ink-200 bg-canvas px-3 py-1 text-[13px]">{c}</span>)}
          </div>
        </div>
        <ol className="relative border-s border-ink-200 ms-3 space-y-6">
          {ev.map(([when, t, d, Ic]) => (
            <li key={t + when} className="ps-7 relative">
              <span className="absolute -start-[13px] top-0.5 h-6 w-6 rounded-full bg-surface border border-ink-200 grid place-items-center text-teal-700">{I(Ic, 'h-3.5 w-3.5')}</span>
              <p className="text-[12.5px] text-ink-500 num">{when}</p>
              <p className="font-semibold">{t}</p>
              <p className="text-[14.5px] text-ink-700">{d}</p>
            </li>
          ))}
        </ol>
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Coordination */
export function Coordination() {
  const steps = [
    ['Accueil', "Le patient est identifié et admis ; un lit est attribué.", Users],
    ['Médecin', 'Consultation, diagnostic, prescription et demandes d’analyses.', Stethoscope],
    ['Laboratoire', 'Prélèvement, saisie, validation et publication des résultats.', FlaskConical],
    ['Infirmier', 'Administration vérifiée, constantes et transmissions.', UserCheck],
    ['Patient', 'Ordonnance, rappels et compte rendu de sortie dans son application.', Smartphone],
  ] as const;
  return (
    <Section id="coordination" eyebrow="Coordination des soins" title="Chacun voit ce qui le concerne, au moment où il en a besoin." intro="Les changements sont propagés en temps réel aux postes et applications autorisés : un résultat publié par le laboratoire apparaît chez le médecin, une prescription signée rejoint immédiatement le plan de soins infirmier.">
      <ol className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {steps.map(([t, d, Ic], k) => (
          <li key={t} className="rounded-xl border border-ink-200 bg-surface p-5 relative">
            <span className="text-[12px] font-semibold text-ink-400 num">0{k + 1}</span>
            <span className="mt-3 h-10 w-10 rounded-lg bg-teal-50 text-teal-700 grid place-items-center">{I(Ic)}</span>
            <p className="mt-3 font-semibold">{t}</p>
            <p className="text-[14px] text-ink-700 mt-1 leading-snug">{d}</p>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ---------------------------------------------------------------- Assistant */
export function Assistant() {
  return (
    <Section id="assistant" eyebrow="Assistant" title="Un assistant qui explique, sans jamais diagnostiquer." tone="white">
      <div className="grid lg:grid-cols-2 gap-14 items-start">
        <div>
          <p className="text-[17px] text-ink-700">L'assistant aide le patient à comprendre son propre dossier : un terme médical, un résultat d'analyse, une consigne d'ordonnance, ou les questions à préparer avant un rendez-vous.</p>
          <ul className="mt-7 space-y-3.5">
            {[
              "Il s'appuie uniquement sur le dossier du patient et une base de connaissances validée, et cite ses sources.",
              'Il ne pose pas de diagnostic et ne modifie jamais un traitement.',
              "Il oriente vers les urgences (SAMU 141, Protection civile 15) lorsque la situation l'exige.",
              "En démonstration, il fonctionne localement : aucune donnée médicale n'est envoyée à un fournisseur d'IA externe.",
            ].map((x) => <li key={x} className="flex gap-3">{I(CheckCircle2, 'h-5 w-5 mt-0.5 shrink-0 text-teal-600')}<span>{x}</span></li>)}
          </ul>
        </div>
        <AssistantMock />
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- Security */
export function Security() {
  const items = [
    [ShieldCheck, 'Contrôle d’accès par patient', 'Chaque requête est évaluée selon le rôle, la relation de soins, le consentement et l’établissement. Un administrateur ne voit pas le contenu clinique.'],
    [FileText, 'Journal d’audit chaîné', 'Les accès et modifications sont inscrits dans un journal en ajout seul, dont l’intégrité est vérifiable par chaînage cryptographique.'],
    [AlertTriangle, "Accès d'urgence encadré", 'Justification obligatoire, ré-authentification, durée limitée, revue a posteriori et notification du patient.'],
    [Lock, 'Protection des sessions', 'Rotation des jetons avec détection de réutilisation, verrouillage biométrique mobile, stockage chiffré sur l’appareil.'],
    [Nfc, 'Jetons sans données', 'Cartes et QR ne portent qu’un jeton aléatoire ; le serveur n’en conserve qu’une empreinte.'],
    [Database, 'Données de démonstration fictives', 'Aucune donnée réelle de patient n’est utilisée dans l’environnement de démonstration.'],
  ] as const;
  return (
    <Section id="securite" eyebrow="Sécurité et confidentialité" title="La confiance se construit dans le code, et se démontre." tone="ink">
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-px bg-ink-700 rounded-xl overflow-hidden">
        {items.map(([Ic, t, d]) => (
          <div key={t} className="bg-ink-900 p-7">
            <span className="text-teal-200">{I(Ic)}</span>
            <p className="mt-4 font-semibold text-white">{t}</p>
            <p className="mt-1.5 text-[14.5px] text-ink-300">{d}</p>
          </div>
        ))}
      </div>
      <p className="mt-10 text-[14.5px] text-ink-300 max-w-3xl">
        S7ETNA est conçu dans la perspective de la loi 09-08 relative à la protection des données personnelles et des exigences de la CNDP.
        Ces mesures techniques ne constituent pas, à elles seules, une conformité réglementaire : un déploiement réel nécessiterait les
        déclarations, autorisations, hébergement et revues juridiques appropriés, qui n'ont pas encore été réalisés.
      </p>
    </Section>
  );
}

/* ---------------------------------------------------------------- Benefits */
export function Benefits() {
  const groups: { id: string; icon: typeof Activity; title: string; items: string[] }[] = [
    { id: 'patients', icon: Smartphone, title: 'Pour les patients', items: ['Un seul identifiant médical, partout', 'Des informations critiques disponibles en urgence', 'Des rappels de traitement fiables', 'La visibilité sur qui consulte le dossier', 'Des documents toujours accessibles'] },
    { id: 'professionnels', icon: Stethoscope, title: 'Pour les professionnels', items: ['Le bon patient identifié en quelques secondes', 'Allergies et traitements visibles avant de prescrire', 'Moins de ressaisie et de transmissions papier', 'Des résultats reçus dès leur publication', 'Une traçabilité claire de chaque acte'] },
    { id: 'etablissements', icon: Building2, title: 'Pour les établissements', items: ['Une vue en temps réel des lits et des admissions', 'Des indicateurs calculés sur l’activité réelle', 'Une coordination entre accueil, soins et laboratoire', 'Un contrôle d’accès et un audit centralisés', 'Une plateforme multi-établissements'] },
  ];
  return (
    <Section id="benefices" eyebrow="Bénéfices" title="Ce que S7ETNA change, pour chacun.">
      <div className="grid lg:grid-cols-3 gap-5">
        {groups.map((g) => (
          <div key={g.id} id={g.id} className="rounded-xl border border-ink-200 bg-surface p-7">
            <span className="h-11 w-11 rounded-lg bg-teal-50 text-teal-700 grid place-items-center">{I(g.icon)}</span>
            <h3 className="mt-4 h-display text-[22px]">{g.title}</h3>
            <ul className="mt-4 space-y-2.5 text-[15px] text-ink-700">{g.items.map((x) => <li key={x} className="flex gap-2.5">{I(CheckCircle2, 'h-[18px] w-[18px] mt-0.5 shrink-0 text-teal-600')}{x}</li>)}</ul>
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------------------------------------------------------- FAQ */
const FAQS: [string, ReactNode][] = [
  ['La carte NFC donne-t-elle accès à mon dossier ?', "Non. La carte permet seulement d'identifier le patient. L'accès est décidé par le serveur selon le rôle du professionnel et sa relation de soins avec vous. Chaque accès est tracé et visible dans votre application."],
  ['Que se passe-t-il si je perds ma carte ?', "Vous la déclarez perdue depuis l'application ; elle est immédiatement révoquée. Une nouvelle carte conserve le même Medical ID et tout votre historique."],
  ['Un professionnel peut-il consulter mon dossier en urgence ?', "Oui, dans un cadre strict : justification obligatoire, ré-authentification, durée limitée, revue ultérieure et notification de l'accès."],
  ["L'assistant peut-il me donner un diagnostic ?", "Non. Il explique des termes, des documents et des consignes à partir de votre dossier, et vous oriente vers un professionnel ou les urgences si nécessaire."],
  ['S7ETNA est-il déjà déployé dans des établissements ?', "Non. S7ETNA est actuellement en phase de démonstration, avec des données entièrement fictives. Nous échangeons avec des établissements intéressés par une phase pilote."],
  ['Dans quelles langues est disponible S7ETNA ?', 'Français, arabe (avec interface de droite à gauche) et anglais, sur les trois applications.'],
  ['Quels appareils sont pris en charge ?', 'Application mobile Android et iOS ; plateforme de bureau Windows. La lecture NFC nécessite un téléphone compatible ou un lecteur de bureau.'],
];
export function Faq() {
  return (
    <Section id="faq" eyebrow="Questions fréquentes" title="Vos questions, nos réponses." tone="white">
      <div className="max-w-3xl divide-y divide-ink-200 border-y border-ink-200">
        {FAQS.map(([q, a]) => (
          <details key={q} className="group py-5">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-6 font-semibold text-[17px]">
              {q}<span className="h-7 w-7 shrink-0 rounded-full border border-ink-200 grid place-items-center text-ink-500 group-open:rotate-45 transition-transform" aria-hidden>+</span>
            </summary>
            <p className="mt-3 text-ink-700">{a}</p>
          </details>
        ))}
      </div>
    </Section>
  );
}
