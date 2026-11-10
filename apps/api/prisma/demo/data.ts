/**
 * Reference data for the synthetic S7ETNA demonstration environment.
 * Every name, number and record is fictional. Telephone numbers use the 0600-0699 / 0700 ranges
 * with random subscriber parts and do not correspond to real persons.
 */
import type { MedRoute, Role } from '@prisma/client';

export const DEMO_PASSWORD = 'S7etna-Demo-2026';

export const MALE = ['Mohamed', 'Ahmed', 'Youssef', 'Hamza', 'Omar', 'Mehdi', 'Rachid', 'Said', 'Abdellah', 'Khalid', 'Hicham', 'Anas', 'Ayoub', 'Ilyas', 'Adil', 'Karim', 'Mustapha', 'Driss', 'Nabil', 'Reda', 'Amine', 'Soufiane', 'Zakaria', 'Brahim', 'Abdelkader', 'Hassan', 'Jamal', 'Tarik'];
export const FEMALE = ['Fatima', 'Khadija', 'Aïcha', 'Meryem', 'Salma', 'Zineb', 'Nadia', 'Houda', 'Imane', 'Rania', 'Ghita', 'Kenza', 'Hajar', 'Sanaa', 'Latifa', 'Naima', 'Samira', 'Loubna', 'Asmae', 'Hind', 'Malika', 'Souad', 'Yasmine', 'Ikram', 'Fadwa', 'Rajae', 'Siham', 'Wafae'];
export const LAST = ['Benjelloun', 'El Idrissi', 'Alaoui', 'Bennani', 'Tazi', 'Fassi', 'Berrada', 'Chraibi', 'Lahlou', 'Saidi', 'Ouazzani', 'Boukili', 'Zerouali', 'Haddad', 'El Amrani', 'Belhaj', 'Kettani', 'Sqalli', 'Benali', 'Mernissi', 'Ziani', 'Bouzidi', 'El Mansouri', 'Lamrani', 'Naciri', 'Cherkaoui', 'Rifai', 'Bakkali', 'Hajji', 'El Ouafi', 'Ait Ouarab', 'Amazigh', 'Oukacha', 'Belkadi', 'Benkirane', 'Daoudi', 'Filali', 'Guessous', 'Jebli', 'Tahiri'];
export const AR_LAST: Record<string, string> = { Benjelloun: 'بنجلون', 'El Idrissi': 'الإدريسي', Alaoui: 'العلوي', Bennani: 'بناني', Tazi: 'التازي', Fassi: 'الفاسي', Berrada: 'برادة', Chraibi: 'الشرايبي', Lahlou: 'لحلو', Saidi: 'السعيدي', Ouazzani: 'الوزاني', Haddad: 'حداد', Ziani: 'الزياني', Filali: 'الفيلالي', Tahiri: 'الطاهري', Naciri: 'الناصري', Cherkaoui: 'الشرقاوي' };

export interface DeptSpec { code: string; name: string; floor: string; rooms: number; bedsPerRoom: number; description: string; ext: string }
export interface HospitalSpec {
  key: 'OUJ' | 'CAS' | 'RBA';
  org: { name: string; type: 'UNIVERSITY_HOSPITAL' | 'PRIVATE_CLINIC' | 'PUBLIC_HOSPITAL_GROUP'; city: string };
  name: string; code: string; city: string; region: string; phone: string;
  type: 'CHU' | 'CHR' | 'CHP' | 'HOPITAL_PUBLIC' | 'CLINIQUE_PRIVEE' | 'CENTRE_SANTE'; address: string; email: string;
  nearby: string[];
  departments: DeptSpec[];
}

export const HOSPITALS: HospitalSpec[] = [
  {
    key: 'OUJ', org: { name: 'CHU Mohammed VI — Oujda', type: 'UNIVERSITY_HOSPITAL', city: 'Oujda' },
    name: 'CHU Mohammed VI', code: 'CHU-OUJ', city: 'Oujda', region: "L'Oriental", phone: '+212536500100',
    type: 'CHU', address: 'Route de Taza, Hay Al Qods', email: 'contact@chu-oujda.demo',
    nearby: ['Oujda', 'Oujda', 'Oujda', 'Berkane', 'Nador', 'Taourirt', 'Jerada', 'Ahfir'],
    departments: [
      { code: 'CARD', name: 'Cardiologie', floor: '2', rooms: 4, bedsPerRoom: 2, description: 'Insuffisance cardiaque, coronaropathies, rythmologie', ext: '2210' },
      { code: 'NEUR', name: 'Neurologie', floor: '3', rooms: 2, bedsPerRoom: 2, description: 'AVC, épilepsie, céphalées', ext: '2310' },
      { code: 'PEDI', name: 'Pédiatrie', floor: '1', rooms: 3, bedsPerRoom: 2, description: 'Pédiatrie générale et infectiologie pédiatrique', ext: '2110' },
      { code: 'URG', name: 'Urgences', floor: 'RDC', rooms: 2, bedsPerRoom: 3, description: 'Accueil des urgences médico-chirurgicales 24 h/24', ext: '2000' },
      { code: 'MINT', name: 'Médecine interne', floor: '3', rooms: 3, bedsPerRoom: 2, description: 'Pathologies chroniques, diabète, infectiologie', ext: '2320' },
      { code: 'CHIR', name: 'Chirurgie générale', floor: '4', rooms: 3, bedsPerRoom: 2, description: 'Chirurgie viscérale programmée et urgente', ext: '2410' },
      { code: 'GYN', name: 'Gynécologie-Obstétrique', floor: '1', rooms: 2, bedsPerRoom: 2, description: 'Suivi de grossesse, gynécologie médicale et chirurgicale', ext: '2120' },
      { code: 'LAB', name: 'Laboratoire central', floor: '-1', rooms: 0, bedsPerRoom: 0, description: 'Biochimie, hématologie, microbiologie', ext: '2900' },
    ],
  },
  {
    key: 'CAS', org: { name: 'Clinique Atlas Santé', type: 'PRIVATE_CLINIC', city: 'Casablanca' },
    name: 'Clinique Atlas Maârif', code: 'ATL-CASA', city: 'Casablanca', region: 'Casablanca-Settat', phone: '+212522400200',
    type: 'CLINIQUE_PRIVEE', address: '24 rue Ibnou Mounir, Maârif', email: 'accueil@clinique-atlas.demo',
    nearby: ['Casablanca', 'Casablanca', 'Casablanca', 'Mohammedia', 'Berrechid', 'El Jadida'],
    departments: [
      { code: 'MG', name: 'Médecine générale', floor: '1', rooms: 3, bedsPerRoom: 1, description: 'Consultations de médecine générale et suivi chronique', ext: '110' },
      { code: 'CARD', name: 'Cardiologie', floor: '2', rooms: 2, bedsPerRoom: 2, description: 'Explorations et suivi cardiologique', ext: '210' },
      { code: 'PEDI', name: 'Pédiatrie', floor: '1', rooms: 2, bedsPerRoom: 2, description: 'Consultations et hospitalisation de jour pédiatriques', ext: '120' },
      { code: 'GYN', name: 'Gynécologie', floor: '3', rooms: 2, bedsPerRoom: 2, description: 'Suivi gynécologique et obstétrical', ext: '310' },
      { code: 'LAB', name: 'Laboratoire', floor: '-1', rooms: 0, bedsPerRoom: 0, description: 'Analyses de biologie médicale', ext: '900' },
    ],
  },
  {
    key: 'RBA', org: { name: 'Hôpital Ibn Sina — Rabat', type: 'PUBLIC_HOSPITAL_GROUP', city: 'Rabat' },
    name: 'Hôpital Ibn Sina', code: 'IBS-RBA', city: 'Rabat', region: 'Rabat-Salé-Kénitra', phone: '+212537670000',
    type: 'HOPITAL_PUBLIC', address: 'Avenue Ibn Rochd, Souissi', email: 'contact@ibnsina-rabat.demo',
    nearby: ['Rabat', 'Rabat', 'Salé', 'Témara', 'Kénitra'],
    departments: [
      { code: 'URG', name: 'Urgences', floor: 'RDC', rooms: 3, bedsPerRoom: 3, description: 'Urgences adultes', ext: '1000' },
      { code: 'PNEU', name: 'Pneumologie', floor: '4', rooms: 3, bedsPerRoom: 2, description: 'Asthme, BPCO, infections respiratoires', ext: '1410' },
      { code: 'NEUR', name: 'Neurologie', floor: '5', rooms: 3, bedsPerRoom: 2, description: 'Neurologie vasculaire et générale', ext: '1510' },
      { code: 'CHIR', name: 'Chirurgie', floor: '6', rooms: 3, bedsPerRoom: 2, description: 'Chirurgie générale et digestive', ext: '1610' },
      { code: 'MG', name: 'Médecine générale', floor: '2', rooms: 2, bedsPerRoom: 2, description: 'Médecine polyvalente', ext: '1210' },
    ],
  },
];

export interface StaffSpec { username?: string; first: string; last: string; role: Role; hospital: HospitalSpec['key']; dept?: string; title: string; specialty?: string; emergency?: boolean; head?: boolean }

/** 1 platform admin · 3 hospital admins · 12 doctors · 15 nurses · 5 receptionists · 3 laboratory technicians. */
export const STAFF: StaffSpec[] = [
  { username: 'admin', first: 'Rachid', last: 'Fassi', role: 'HOSPITAL_ADMIN', hospital: 'OUJ', title: 'Directeur administratif' },
  { username: 'admin-casa', first: 'Loubna', last: 'Kettani', role: 'HOSPITAL_ADMIN', hospital: 'CAS', title: 'Directrice des opérations' },
  { username: 'admin-rabat', first: 'Driss', last: 'Naciri', role: 'HOSPITAL_ADMIN', hospital: 'RBA', title: 'Administrateur hospitalier' },
  // Doctors (12)
  { username: 'doctor', first: 'Karim', last: 'El Mansouri', role: 'DOCTOR', hospital: 'OUJ', dept: 'CARD', title: 'Cardiologue', specialty: 'Cardiologie', emergency: true, head: true },
  { first: 'Sanaa', last: 'Belhaj', role: 'DOCTOR', hospital: 'OUJ', dept: 'NEUR', title: 'Neurologue', specialty: 'Neurologie', head: true },
  { username: 'doctor-peds', first: 'Nabil', last: 'Cherkaoui', role: 'DOCTOR', hospital: 'OUJ', dept: 'PEDI', title: 'Pédiatre', specialty: 'Pédiatrie', head: true },
  { username: 'emergency', first: 'Yassine', last: 'Chraibi', role: 'DOCTOR', hospital: 'OUJ', dept: 'URG', title: 'Urgentiste', specialty: "Médecine d'urgence", emergency: true, head: true },
  { username: 'doctor-mi', first: 'Imane', last: 'Berrada', role: 'DOCTOR', hospital: 'OUJ', dept: 'MINT', title: 'Interniste', specialty: 'Médecine interne', head: true },
  { first: 'Hassan', last: 'Lamrani', role: 'DOCTOR', hospital: 'OUJ', dept: 'CHIR', title: 'Chirurgien viscéral', specialty: 'Chirurgie générale', head: true },
  { first: 'Asmae', last: 'Sqalli', role: 'DOCTOR', hospital: 'OUJ', dept: 'GYN', title: 'Gynécologue-obstétricienne', specialty: 'Gynécologie-obstétrique', head: true },
  { username: 'doctor-casa', first: 'Leila', last: 'Tazi', role: 'DOCTOR', hospital: 'CAS', dept: 'MG', title: 'Médecin généraliste', specialty: 'Médecine générale', head: true },
  { first: 'Omar', last: 'Benkirane', role: 'DOCTOR', hospital: 'CAS', dept: 'CARD', title: 'Cardiologue', specialty: 'Cardiologie', head: true },
  { first: 'Hind', last: 'Guessous', role: 'DOCTOR', hospital: 'CAS', dept: 'GYN', title: 'Gynécologue', specialty: 'Gynécologie', head: true },
  { username: 'doctor-rabat', first: 'Mehdi', last: 'Alaoui', role: 'DOCTOR', hospital: 'RBA', dept: 'PNEU', title: 'Pneumologue', specialty: 'Pneumologie', emergency: true, head: true },
  { first: 'Fadwa', last: 'Rifai', role: 'DOCTOR', hospital: 'RBA', dept: 'URG', title: 'Urgentiste', specialty: "Médecine d'urgence", emergency: true, head: true },
  // Nurses (15)
  { username: 'nurse', first: 'Nadia', last: 'Ouazzani', role: 'NURSE', hospital: 'OUJ', dept: 'CARD', title: 'Infirmière', emergency: true },
  { first: 'Brahim', last: 'Ait Ouarab', role: 'NURSE', hospital: 'OUJ', dept: 'CARD', title: 'Infirmier' },
  { username: 'nurse-mi', first: 'Houda', last: 'Ziani', role: 'NURSE', hospital: 'OUJ', dept: 'MINT', title: 'Infirmière', emergency: true },
  { first: 'Jamal', last: 'Bouzidi', role: 'NURSE', hospital: 'OUJ', dept: 'NEUR', title: 'Infirmier' },
  { first: 'Ikram', last: 'Benali', role: 'NURSE', hospital: 'OUJ', dept: 'PEDI', title: 'Infirmière puéricultrice' },
  { first: 'Tarik', last: 'Hajji', role: 'NURSE', hospital: 'OUJ', dept: 'URG', title: 'Infirmier urgentiste', emergency: true },
  { first: 'Wafae', last: 'Jebli', role: 'NURSE', hospital: 'OUJ', dept: 'CHIR', title: 'Infirmière de bloc' },
  { first: 'Rajae', last: 'Daoudi', role: 'NURSE', hospital: 'OUJ', dept: 'GYN', title: 'Sage-femme' },
  { first: 'Siham', last: 'Filali', role: 'NURSE', hospital: 'CAS', dept: 'MG', title: 'Infirmière' },
  { first: 'Zakaria', last: 'Oukacha', role: 'NURSE', hospital: 'CAS', dept: 'CARD', title: 'Infirmier' },
  { first: 'Yasmine', last: 'Belkadi', role: 'NURSE', hospital: 'CAS', dept: 'PEDI', title: 'Infirmière' },
  { first: 'Souad', last: 'Mernissi', role: 'NURSE', hospital: 'CAS', dept: 'GYN', title: 'Sage-femme' },
  { first: 'Anas', last: 'El Ouafi', role: 'NURSE', hospital: 'RBA', dept: 'PNEU', title: 'Infirmier', emergency: true },
  { first: 'Malika', last: 'Tahiri', role: 'NURSE', hospital: 'RBA', dept: 'URG', title: 'Infirmière urgentiste', emergency: true },
  { first: 'Abdelkader', last: 'Bakkali', role: 'NURSE', hospital: 'RBA', dept: 'NEUR', title: 'Infirmier' },
  // Receptionists (5)
  { username: 'reception', first: 'Salma', last: 'Bennani', role: 'RECEPTIONIST', hospital: 'OUJ', title: "Agent d'accueil" },
  { first: 'Mustapha', last: 'Lahlou', role: 'RECEPTIONIST', hospital: 'OUJ', title: "Agent d'admission" },
  { username: 'reception-casa', first: 'Ghita', last: 'Alaoui', role: 'RECEPTIONIST', hospital: 'CAS', title: "Chargée d'accueil" },
  { first: 'Reda', last: 'Haddad', role: 'RECEPTIONIST', hospital: 'CAS', title: "Agent d'accueil" },
  { first: 'Latifa', last: 'Saidi', role: 'RECEPTIONIST', hospital: 'RBA', title: "Agent d'accueil" },
  // Laboratory
  { username: 'lab', first: 'Hajar', last: 'Saidi', role: 'LAB_TECHNICIAN', hospital: 'OUJ', dept: 'LAB', title: 'Technicienne de laboratoire' },
  { first: 'Ayoub', last: 'Zerouali', role: 'LAB_TECHNICIAN', hospital: 'OUJ', dept: 'LAB', title: 'Technicien de laboratoire' },
  { first: 'Meryem', last: 'Cherkaoui', role: 'LAB_TECHNICIAN', hospital: 'CAS', dept: 'LAB', title: 'Biologiste assistante' },
];

export const MEDICATIONS: [string, string, string, string, string, MedRoute, string, string?][] = [
  ['Doliprane', 'Paracétamol', 'paracetamol,acetaminophene', 'Comprimé', '1 g', 'ORAL', 'N02BE01', 'Max 4 g/24 h'],
  ['Doliprane sirop', 'Paracétamol', 'paracetamol,acetaminophene', 'Suspension buvable', '2,4 %', 'ORAL', 'N02BE01', 'Dose-poids : 15 mg/kg/prise'],
  ['Amoxicilline', 'Amoxicilline', 'amoxicilline,amoxicillin,penicilline,penicillin,betalactamine', 'Gélule', '500 mg', 'ORAL', 'J01CA04'],
  ['Augmentin', 'Amoxicilline + acide clavulanique', 'amoxicilline,amoxicillin,penicilline,penicillin,betalactamine', 'Comprimé', '1 g', 'ORAL', 'J01CR02'],
  ['Rocéphine', 'Ceftriaxone', 'ceftriaxone,cephalosporine,cephalosporin,betalactamine', 'Injectable', '1 g', 'IV', 'J01DD04'],
  ['Azithromycine', 'Azithromycine', 'azithromycine,macrolide', 'Comprimé', '500 mg', 'ORAL', 'J01FA10'],
  ['Flagyl', 'Métronidazole', 'metronidazole', 'Comprimé', '500 mg', 'ORAL', 'J01XD01'],
  ['Brufen', 'Ibuprofène', 'ibuprofene,ibuprofen,ains,nsaid', 'Comprimé', '400 mg', 'ORAL', 'M01AE01'],
  ['Kardégic', 'Acide acétylsalicylique', 'aspirine,aspirin,ains,nsaid,salicyle', 'Sachet', '75 mg', 'ORAL', 'B01AC06'],
  ['Glucophage', 'Metformine', 'metformine,metformin', 'Comprimé', '850 mg', 'ORAL', 'A10BA02'],
  ['Lantus', 'Insuline glargine', 'insuline,insulin', 'Stylo injectable', '100 UI/mL', 'SC', 'A10AE04'],
  ['Amlor', 'Amlodipine', 'amlodipine', 'Gélule', '5 mg', 'ORAL', 'C08CA01'],
  ['Cozaar', 'Losartan', 'losartan', 'Comprimé', '50 mg', 'ORAL', 'C09CA01'],
  ['Bisoprolol', 'Bisoprolol', 'bisoprolol,betabloquant', 'Comprimé', '2,5 mg', 'ORAL', 'C07AB07'],
  ['Lasilix', 'Furosémide', 'furosemide', 'Comprimé', '40 mg', 'ORAL', 'C03CA01'],
  ['Lovenox', 'Énoxaparine', 'enoxaparine,heparine,heparin', 'Seringue', '4000 UI', 'SC', 'B01AB05'],
  ['Tahor', 'Atorvastatine', 'atorvastatine,statine', 'Comprimé', '20 mg', 'ORAL', 'C10AA05'],
  ['Mopral', 'Oméprazole', 'omeprazole', 'Gélule', '20 mg', 'ORAL', 'A02BC01'],
  ['Ventoline', 'Salbutamol', 'salbutamol', 'Aérosol', '100 µg/dose', 'INHALED', 'R03AC02'],
  ['Seretide', 'Salmétérol + fluticasone', 'salmeterol,fluticasone,corticoide', 'Diskus', '50/250 µg', 'INHALED', 'R03AK06'],
  ['Solupred', 'Prednisolone', 'prednisolone,corticoide', 'Comprimé', '20 mg', 'ORAL', 'H02AB06'],
  ['Tramadol', 'Tramadol', 'tramadol,opioide', 'Gélule', '50 mg', 'ORAL', 'N02AX02'],
  ['Keppra', 'Lévétiracétam', 'levetiracetam', 'Comprimé', '500 mg', 'ORAL', 'N03AX14'],
  ['Levothyrox', 'Lévothyroxine', 'levothyroxine', 'Comprimé', '75 µg', 'ORAL', 'H03AA01'],
  ['Tardyferon', 'Sulfate ferreux', 'fer,sulfate ferreux', 'Comprimé', '80 mg', 'ORAL', 'B03AA07'],
  ['Spéciafoldine', 'Acide folique', 'acide folique', 'Comprimé', '5 mg', 'ORAL', 'B03BB01'],
  ['Spasfon', 'Phloroglucinol', 'phloroglucinol', 'Comprimé', '80 mg', 'ORAL', 'A03AX12'],
  ['Sérum physiologique', 'Chlorure de sodium 0,9 %', 'chlorure de sodium', 'Poche', '500 mL', 'IV', 'B05XA03'],
];

export const LAB_TESTS = [
  { code: 'HB', name: 'Hémoglobine', unit: 'g/dL', referenceLow: 12, referenceHigh: 17 },
  { code: 'GB', name: 'Leucocytes', unit: '10³/µL', referenceLow: 4, referenceHigh: 10 },
  { code: 'PLQ', name: 'Plaquettes', unit: '10³/µL', referenceLow: 150, referenceHigh: 400 },
  { code: 'GLY', name: 'Glycémie à jeun', unit: 'g/L', referenceLow: 0.7, referenceHigh: 1.1 },
  { code: 'HBA1C', name: 'Hémoglobine glyquée', unit: '%', referenceLow: 4, referenceHigh: 6 },
  { code: 'CREA', name: 'Créatinine', unit: 'mg/L', referenceLow: 6, referenceHigh: 12 },
  { code: 'UREE', name: 'Urée', unit: 'g/L', referenceLow: 0.15, referenceHigh: 0.45 },
  { code: 'K', name: 'Potassium', unit: 'mmol/L', referenceLow: 3.5, referenceHigh: 5 },
  { code: 'NA', name: 'Sodium', unit: 'mmol/L', referenceLow: 135, referenceHigh: 145 },
  { code: 'CRP', name: 'Protéine C réactive', unit: 'mg/L', referenceLow: 0, referenceHigh: 6 },
  { code: 'TROP', name: 'Troponine I hs', unit: 'ng/L', referenceLow: 0, referenceHigh: 34 },
  { code: 'BNP', name: 'NT-proBNP', unit: 'pg/mL', referenceLow: 0, referenceHigh: 125 },
  { code: 'CHOL', name: 'Cholestérol total', unit: 'g/L', referenceLow: 1.5, referenceHigh: 2 },
  { code: 'LDL', name: 'LDL-cholestérol', unit: 'g/L', referenceLow: 0.5, referenceHigh: 1.6 },
  { code: 'TSH', name: 'TSH', unit: 'mUI/L', referenceLow: 0.4, referenceHigh: 4 },
  { code: 'ALT', name: 'ALAT', unit: 'UI/L', referenceLow: 7, referenceHigh: 40 },
  { code: 'FERR', name: 'Ferritine', unit: 'µg/L', referenceLow: 15, referenceHigh: 150 },
];

export interface RxSpec { med: string; dose: number; unit: string; route: MedRoute; times: string[]; days: number; instructions?: string }
export interface LabSpec { code: string; range: [number, number]; decimals?: number }
export interface Scenario {
  key: string;
  dept: string; // department code where it is followed
  ageRange: [number, number];
  sex?: 'MALE' | 'FEMALE';
  condition?: { name: string; code: string; severity: 'LOW' | 'MODERATE' | 'HIGH' | 'CRITICAL'; category?: string };
  complaints: string[];
  diagnosis: { code: string; description: string };
  findings: string[];
  plan: string;
  dietary?: string;
  followUp: string;
  rx: RxSpec[];
  labs: LabSpec[];
  vitals: Partial<Record<'HEART_RATE' | 'SYSTOLIC_BP' | 'DIASTOLIC_BP' | 'TEMPERATURE' | 'SPO2' | 'RESPIRATORY_RATE' | 'GLUCOSE' | 'PAIN_SCORE', [number, number]>>;
  admission?: { reason: string; summary: string; recommendations: string };
  nursing: string[];
}

const BASE_VITALS = { HEART_RATE: [64, 88], SYSTOLIC_BP: [112, 134], DIASTOLIC_BP: [68, 84], TEMPERATURE: [36.4, 37.2], SPO2: [96, 99] } as Scenario['vitals'];

export const SCENARIOS: Scenario[] = [
  {
    key: 'hta', dept: 'CARD', ageRange: [45, 78],
    condition: { name: 'Hypertension artérielle essentielle', code: 'I10', severity: 'MODERATE' },
    complaints: ['Suivi tensionnel', 'Céphalées matinales', 'Contrôle de la tension artérielle'],
    diagnosis: { code: 'I10', description: 'Hypertension artérielle essentielle' },
    findings: ['PA 152/94 mmHg aux deux bras, auscultation cardiaque normale.', 'PA 146/90 mmHg, pas de signe d\'insuffisance cardiaque.', 'PA 138/86 mmHg sous traitement, bonne observance déclarée.'],
    plan: 'Poursuite de l\'inhibiteur calcique, mesures hygiéno-diététiques, automesure tensionnelle.',
    dietary: 'Régime pauvre en sel (< 5 g/j) : éviter bouillons cubes, olives et charcuterie ; privilégier fruits et légumes.',
    followUp: 'Contrôle dans 3 mois avec bilan lipidique et créatinine.',
    rx: [{ med: 'Amlor', dose: 5, unit: 'mg', route: 'ORAL', times: ['08:00'], days: 90, instructions: 'Le matin, avec un verre d\'eau.' }],
    labs: [{ code: 'CREA', range: [7, 12] }, { code: 'K', range: [3.8, 4.8], decimals: 1 }, { code: 'CHOL', range: [1.8, 2.5], decimals: 2 }],
    vitals: { ...BASE_VITALS, SYSTOLIC_BP: [138, 162], DIASTOLIC_BP: [84, 98] },
    nursing: ['Éducation à l\'automesure tensionnelle réalisée.', 'Patient informé des signes d\'alerte (céphalées intenses, troubles visuels).'],
  },
  {
    key: 'diabete', dept: 'MINT', ageRange: [40, 75],
    condition: { name: 'Diabète de type 2', code: 'E11', severity: 'MODERATE' },
    complaints: ['Suivi du diabète', 'Polyurie et asthénie', 'Résultats de glycémie élevés'],
    diagnosis: { code: 'E11.9', description: 'Diabète de type 2 sans complication' },
    findings: ['IMC 31, pieds sans lésion, monofilament perçu.', 'Glycémie capillaire 1,82 g/L, pas de cétose.', 'Examen des pieds normal, pas de neuropathie clinique.'],
    plan: 'Metformine au milieu des repas, activité physique 30 min/j, fond d\'œil annuel.',
    dietary: 'Réduire sucres rapides et boissons sucrées, fractionner les repas, privilégier céréales complètes et légumineuses.',
    followUp: 'HbA1c dans 3 mois, consultation diététique.',
    rx: [{ med: 'Glucophage', dose: 850, unit: 'mg', route: 'ORAL', times: ['08:00', '20:00'], days: 90, instructions: 'Au milieu du repas.' }],
    labs: [{ code: 'GLY', range: [1.25, 1.9], decimals: 2 }, { code: 'HBA1C', range: [6.8, 8.9], decimals: 1 }, { code: 'CREA', range: [7, 13] }],
    vitals: { ...BASE_VITALS, GLUCOSE: [1.2, 2.1] },
    admission: { reason: 'Déséquilibre glycémique avec hyperglycémie à 3 g/L', summary: 'Équilibration glycémique sous insulinothérapie transitoire puis reprise de la metformine.', recommendations: 'Autosurveillance glycémique 2 fois/j, consultation diététique.' },
    nursing: ['Glycémie capillaire contrôlée avant repas.', 'Éducation à l\'autosurveillance glycémique.', 'Glycémie de 18 h : 1,64 g/L.'],
  },
  {
    key: 'ic', dept: 'CARD', ageRange: [58, 85],
    condition: { name: 'Insuffisance cardiaque chronique', code: 'I50.9', severity: 'HIGH' },
    complaints: ['Dyspnée d\'effort aggravée', 'Œdèmes des membres inférieurs', 'Prise de poids rapide'],
    diagnosis: { code: 'I50.1', description: 'Décompensation cardiaque gauche' },
    findings: ['Crépitants aux deux bases, œdèmes bilatéraux prenant le godet.', 'Turgescence jugulaire, SpO₂ 92 % en air ambiant.'],
    plan: 'Diurétique IV puis relais oral, bêtabloquant, restriction hydrosodée, surveillance pondérale quotidienne.',
    dietary: 'Restriction sodée stricte (< 3 g/j) et apports hydriques limités à 1,5 L/j.',
    followUp: 'Consultation de cardiologie à 15 jours avec ionogramme.',
    rx: [{ med: 'Lasilix', dose: 40, unit: 'mg', route: 'ORAL', times: ['08:00', '14:00'], days: 10 }, { med: 'Bisoprolol', dose: 2.5, unit: 'mg', route: 'ORAL', times: ['08:00'], days: 60 }, { med: 'Lovenox', dose: 4000, unit: 'UI', route: 'SC', times: ['20:00'], days: 7, instructions: 'Injection sous-cutanée abdominale.' }],
    labs: [{ code: 'BNP', range: [900, 3800] }, { code: 'K', range: [3.4, 4.6], decimals: 1 }, { code: 'NA', range: [133, 140] }, { code: 'CREA', range: [10, 18] }, { code: 'TROP', range: [12, 40] }],
    vitals: { ...BASE_VITALS, HEART_RATE: [84, 104], SPO2: [90, 95], RESPIRATORY_RATE: [18, 24] },
    admission: { reason: 'Décompensation cardiaque gauche', summary: 'Décompensation cardiaque traitée par diurétiques IV avec perte de 3 kg. Ionogramme stable.', recommendations: 'Pesée quotidienne, consulter si prise de 2 kg en 3 jours. Restriction sodée.' },
    nursing: ['Pesée quotidienne : -0,8 kg.', 'Diurèse des 24 h : 2 100 mL.', 'Dyspnée améliorée, patient installé en position demi-assise.', 'Œdèmes des membres inférieurs en régression.'],
  },
  {
    key: 'asthme', dept: 'PNEU', ageRange: [16, 55],
    condition: { name: 'Asthme persistant modéré', code: 'J45.4', severity: 'MODERATE' },
    complaints: ['Gêne respiratoire nocturne', 'Toux sèche et sifflements', 'Suivi de l\'asthme'],
    diagnosis: { code: 'J45.4', description: 'Asthme persistant modéré non contrôlé' },
    findings: ['Sibilants expiratoires diffus, DEP à 68 % de la théorique.', 'Auscultation normale ce jour, DEP 85 %.'],
    plan: 'Traitement de fond par association fixe, bronchodilatateur à la demande, éviction des allergènes.',
    followUp: 'Réévaluation du contrôle de l\'asthme dans 3 mois.',
    rx: [{ med: 'Seretide', dose: 1, unit: 'inhalation', route: 'INHALED', times: ['08:00', '20:00'], days: 90, instructions: 'Se rincer la bouche après chaque prise.' }, { med: 'Ventoline', dose: 2, unit: 'bouffées', route: 'INHALED', times: ['08:00'], days: 90, instructions: 'En cas de gêne, en plus de la prise programmée.' }],
    labs: [{ code: 'GB', range: [6, 10], decimals: 1 }, { code: 'CRP', range: [1, 5] }],
    vitals: { ...BASE_VITALS, RESPIRATORY_RATE: [16, 22], SPO2: [94, 98] },
    nursing: ['Technique d\'inhalation vérifiée et corrigée.', 'DEP mesuré à 320 L/min.'],
  },
  {
    key: 'pneumopathie', dept: 'MINT', ageRange: [30, 85],
    complaints: ['Fièvre et toux productive', 'Douleur thoracique et fièvre'],
    diagnosis: { code: 'J18.9', description: 'Pneumopathie aiguë communautaire' },
    findings: ['Foyer de crépitants base droite, T° 39,1 °C.', 'Matité basale droite, polypnée à 24/min.'],
    plan: 'Antibiothérapie probabiliste, antipyrétiques, kinésithérapie respiratoire.',
    followUp: 'Radiographie de contrôle à 6 semaines.',
    rx: [{ med: 'Rocéphine', dose: 1, unit: 'g', route: 'IV', times: ['09:00'], days: 7 }, { med: 'Doliprane', dose: 1, unit: 'g', route: 'ORAL', times: ['06:00', '12:00', '18:00', '23:00'], days: 3, instructions: 'Si température > 38,5 °C ; respecter 6 h entre deux prises.' }],
    labs: [{ code: 'GB', range: [12, 18], decimals: 1 }, { code: 'CRP', range: [60, 180] }, { code: 'HB', range: [11, 14], decimals: 1 }],
    vitals: { ...BASE_VITALS, TEMPERATURE: [37.8, 39.4], HEART_RATE: [88, 112], RESPIRATORY_RATE: [20, 26], SPO2: [91, 96] },
    admission: { reason: 'Pneumopathie communautaire avec désaturation', summary: 'Pneumopathie traitée par ceftriaxone IV 7 jours. Apyrexie à J3, CRP en baisse.', recommendations: 'Terminer le traitement, repos, consulter si fièvre récidivante.' },
    nursing: ['Température 38,6 °C à 14 h, antipyrétique administré.', 'Kinésithérapie respiratoire réalisée.', 'Expectorations moins abondantes.'],
  },
  {
    key: 'epilepsie', dept: 'NEUR', ageRange: [14, 50],
    condition: { name: 'Épilepsie focale', code: 'G40.1', severity: 'HIGH' },
    complaints: ['Suivi de l\'épilepsie', 'Crise convulsive la semaine dernière'],
    diagnosis: { code: 'G40.1', description: 'Épilepsie focale symptomatique' },
    findings: ['Examen neurologique normal en intercritique.', 'Pas de déficit, morsure latérale de langue récente.'],
    plan: 'Lévétiracétam au long cours, éviter la privation de sommeil, pas de conduite automobile.',
    followUp: 'Consultation de neurologie dans 6 mois, EEG de contrôle.',
    rx: [{ med: 'Keppra', dose: 500, unit: 'mg', route: 'ORAL', times: ['08:00', '20:00'], days: 180, instructions: 'Ne jamais arrêter brutalement.' }],
    labs: [{ code: 'ALT', range: [14, 38] }, { code: 'NA', range: [136, 143] }],
    vitals: BASE_VITALS,
    admission: { reason: 'Crises convulsives répétées', summary: 'Surveillance neurologique 72 h, adaptation du lévétiracétam, pas de récidive.', recommendations: 'Observance stricte, éviter la privation de sommeil, consulter en cas de nouvelle crise.' },
    nursing: ['Patient informé de la conduite à tenir en cas de crise.', 'Surveillance neurologique horaire : pas de crise.', 'Barrières de lit relevées, prévention des chutes.'],
  },
  {
    key: 'migraine', dept: 'NEUR', ageRange: [18, 50], sex: 'FEMALE',
    complaints: ['Céphalées récurrentes', 'Migraines avec nausées'],
    diagnosis: { code: 'G43.0', description: 'Migraine sans aura' },
    findings: ['Examen neurologique normal, pas de signe de gravité.'],
    plan: 'Traitement de crise par AINS, agenda des céphalées.',
    followUp: 'Réévaluation dans 3 mois avec agenda.',
    rx: [{ med: 'Brufen', dose: 400, unit: 'mg', route: 'ORAL', times: ['08:00'], days: 10, instructions: 'Uniquement en cas de crise, pendant le repas.' }],
    labs: [],
    vitals: { ...BASE_VITALS, PAIN_SCORE: [3, 7] },
    nursing: [],
  },
  {
    key: 'bronchiolite', dept: 'PEDI', ageRange: [1, 4],
    complaints: ['Toux et gêne respiratoire chez le nourrisson', 'Fièvre et rhinorrhée'],
    diagnosis: { code: 'J21.9', description: 'Bronchiolite aiguë' },
    findings: ['Sibilants et crépitants bilatéraux, tirage léger.', 'Rhinite, T° 38,2 °C, alimentation conservée.'],
    plan: 'Désobstruction rhinopharyngée, fractionnement des repas, surveillance de la fréquence respiratoire.',
    followUp: 'Revoir sous 48 h si aggravation.',
    rx: [{ med: 'Doliprane sirop', dose: 5, unit: 'mL', route: 'ORAL', times: ['08:00', '14:00', '20:00'], days: 3, instructions: 'Si fièvre ; dose-poids à respecter.' }],
    labs: [{ code: 'CRP', range: [4, 20] }],
    vitals: { HEART_RATE: [110, 140], TEMPERATURE: [37.6, 38.6], SPO2: [93, 97], RESPIRATORY_RATE: [34, 48] },
    admission: { reason: 'Bronchiolite avec difficultés alimentaires', summary: 'Hospitalisation de 3 jours pour bronchiolite. Amélioration sous désobstruction et fractionnement.', recommendations: 'Lavages de nez, fractionner les biberons, consulter si gêne respiratoire.' },
    nursing: ['Désobstruction rhinopharyngée réalisée.', 'Biberon pris en totalité, pas de vomissement.', 'Parents formés au lavage de nez.'],
  },
  {
    key: 'otite', dept: 'PEDI', ageRange: [2, 10],
    complaints: ['Otalgie et fièvre', 'Douleur à l\'oreille droite'],
    diagnosis: { code: 'H66.9', description: 'Otite moyenne aiguë' },
    findings: ['Tympan droit bombé et congestif, T° 38,7 °C.'],
    plan: 'Antibiothérapie 8 jours, antalgique, contrôle si persistance.',
    followUp: 'Contrôle otoscopique à la fin du traitement.',
    rx: [{ med: 'Amoxicilline', dose: 250, unit: 'mg', route: 'ORAL', times: ['08:00', '14:00', '20:00'], days: 8 }, { med: 'Doliprane sirop', dose: 5, unit: 'mL', route: 'ORAL', times: ['08:00', '20:00'], days: 3 }],
    labs: [],
    vitals: { HEART_RATE: [95, 125], TEMPERATURE: [37.8, 39], SPO2: [97, 99] },
    nursing: [],
  },
  {
    key: 'appendicite', dept: 'CHIR', ageRange: [16, 45],
    complaints: ['Douleur de la fosse iliaque droite', 'Douleur abdominale et vomissements'],
    diagnosis: { code: 'K35.8', description: 'Appendicite aiguë' },
    findings: ['Défense en fosse iliaque droite, Blumberg positif.', 'Douleur FID, T° 38,2 °C.'],
    plan: 'Appendicectomie cœlioscopique, antalgie, prévention thromboembolique.',
    followUp: 'Consultation post-opératoire à J10, ablation des fils.',
    rx: [{ med: 'Doliprane', dose: 1, unit: 'g', route: 'ORAL', times: ['06:00', '12:00', '18:00', '23:00'], days: 5 }, { med: 'Tramadol', dose: 50, unit: 'mg', route: 'ORAL', times: ['08:00', '20:00'], days: 3, instructions: 'Si douleur non soulagée par le paracétamol.' }, { med: 'Lovenox', dose: 4000, unit: 'UI', route: 'SC', times: ['20:00'], days: 5 }],
    labs: [{ code: 'GB', range: [11, 17], decimals: 1 }, { code: 'CRP', range: [20, 90] }, { code: 'HB', range: [12, 15], decimals: 1 }],
    vitals: { ...BASE_VITALS, TEMPERATURE: [37.4, 38.4], PAIN_SCORE: [2, 6] },
    admission: { reason: 'Appendicite aiguë — appendicectomie', summary: 'Appendicectomie cœlioscopique sans complication. Reprise du transit à J1.', recommendations: 'Pas de port de charges lourdes pendant 3 semaines. Soins de pansement tous les 2 jours.' },
    nursing: ['Pansement propre et sec.', 'Premier lever réalisé avec aide.', 'Douleur évaluée à 3/10 après antalgique.', 'Reprise alimentaire bien tolérée.'],
  },
  {
    key: 'grossesse', dept: 'GYN', ageRange: [22, 38], sex: 'FEMALE',
    complaints: ['Suivi de grossesse', 'Consultation prénatale du 2e trimestre'],
    diagnosis: { code: 'Z34.0', description: 'Surveillance de grossesse normale' },
    findings: ['Hauteur utérine conforme au terme, bruits du cœur fœtal perçus.', 'Grossesse évolutive, échographie morphologique normale.'],
    plan: 'Supplémentation en fer et acide folique, suivi prénatal mensuel.',
    dietary: 'Alimentation variée riche en fer ; éviter fromages au lait cru et viande insuffisamment cuite.',
    followUp: 'Consultation prénatale dans 4 semaines.',
    rx: [{ med: 'Tardyferon', dose: 80, unit: 'mg', route: 'ORAL', times: ['12:00'], days: 60, instructions: 'À distance du thé et du café.' }, { med: 'Spéciafoldine', dose: 5, unit: 'mg', route: 'ORAL', times: ['08:00'], days: 60 }],
    labs: [{ code: 'HB', range: [10.2, 12.6], decimals: 1 }, { code: 'FERR', range: [9, 40] }, { code: 'GLY', range: [0.75, 0.95], decimals: 2 }],
    vitals: BASE_VITALS,
    admission: { reason: 'Surveillance de grossesse — menace d\'accouchement prématuré', summary: 'Tocolyse et surveillance materno-fœtale ; disparition des contractions.', recommendations: 'Repos relatif, consulter en cas de contractions ou de perte de liquide.' },
    nursing: ['Conseils hygiéno-diététiques de grossesse délivrés.', 'Monitoring fœtal réalisé : rythme normal.', 'Pas de contraction ressentie depuis 12 h.'],
  },
  {
    key: 'hypothyroidie', dept: 'MG', ageRange: [30, 70], sex: 'FEMALE',
    condition: { name: 'Hypothyroïdie', code: 'E03.9', severity: 'LOW' },
    complaints: ['Asthénie et prise de poids', 'Suivi thyroïdien'],
    diagnosis: { code: 'E03.9', description: 'Hypothyroïdie' },
    findings: ['Peau sèche, bradycardie à 58/min, pas de goitre palpable.'],
    plan: 'Lévothyroxine à jeun, ajustement selon TSH.',
    followUp: 'TSH de contrôle dans 6 semaines.',
    rx: [{ med: 'Levothyrox', dose: 75, unit: 'µg', route: 'ORAL', times: ['07:00'], days: 90, instructions: 'À jeun, 30 minutes avant le petit-déjeuner.' }],
    labs: [{ code: 'TSH', range: [4.8, 9.5], decimals: 1 }, { code: 'CHOL', range: [1.9, 2.4], decimals: 2 }],
    vitals: { ...BASE_VITALS, HEART_RATE: [56, 66] },
    nursing: [],
  },
  {
    key: 'gastrite', dept: 'MG', ageRange: [25, 65],
    complaints: ['Brûlures épigastriques', 'Douleurs d\'estomac après les repas'],
    diagnosis: { code: 'K29.7', description: 'Gastrite' },
    findings: ['Sensibilité épigastrique, pas de défense, pas de signe de saignement.'],
    plan: 'IPP 4 semaines, éviction des AINS, règles hygiéno-diététiques.',
    dietary: 'Éviter épices fortes, café et repas tardifs ; fractionner les repas.',
    followUp: 'Revoir dans 1 mois ; fibroscopie si persistance.',
    rx: [{ med: 'Mopral', dose: 20, unit: 'mg', route: 'ORAL', times: ['07:30'], days: 28, instructions: 'Le matin à jeun.' }],
    labs: [{ code: 'HB', range: [12.5, 15.5], decimals: 1 }],
    vitals: BASE_VITALS,
    nursing: [],
  },
  {
    key: 'avc', dept: 'NEUR', ageRange: [55, 85],
    condition: { name: 'Antécédent d\'AVC ischémique', code: 'I63.9', severity: 'HIGH' },
    complaints: ['Déficit brutal de l\'hémicorps droit', 'Troubles de la parole'],
    diagnosis: { code: 'I63.9', description: 'Accident vasculaire cérébral ischémique' },
    findings: ['Hémiparésie droite, aphasie de Broca, NIHSS 7.', 'Récupération motrice partielle, NIHSS 3.'],
    plan: 'Antiagrégant, statine, rééducation, contrôle des facteurs de risque.',
    followUp: 'Consultation neurovasculaire à 3 mois.',
    rx: [{ med: 'Kardégic', dose: 75, unit: 'mg', route: 'ORAL', times: ['12:00'], days: 180 }, { med: 'Tahor', dose: 20, unit: 'mg', route: 'ORAL', times: ['20:00'], days: 180 }],
    labs: [{ code: 'LDL', range: [1.2, 1.8], decimals: 2 }, { code: 'GLY', range: [0.9, 1.3], decimals: 2 }, { code: 'PLQ', range: [180, 320] }],
    vitals: { ...BASE_VITALS, SYSTOLIC_BP: [140, 168] },
    admission: { reason: 'AVC ischémique sylvien gauche', summary: 'AVC ischémique sylvien gauche, récupération partielle. Bilan étiologique : athérome carotidien.', recommendations: 'Rééducation orthophonique et kinésithérapie. Observance stricte de l\'antiagrégant.' },
    nursing: ['Test de déglutition validé.', 'Prévention d\'escarres : changement de position toutes les 3 h.', 'Patient orienté, parole plus fluide.'],
  },
];
