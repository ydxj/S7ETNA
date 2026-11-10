/**
 * Dictionary extension for the workspace, analytics, directory and mobile redesign.
 * French is canonical; English and Arabic are typed against it so a missing key fails the build.
 */
import { arMx, enMx, frMx } from './mobile-ext';
import { arNfc, enNfc, frNfc } from './nfc-ext';

type Widen<T> = { [K in keyof T]: T[K] extends string ? string : Widen<T[K]> };

export const frExt = {
  mx: frMx,
  nfcx: frNfc,
  orgs: { add: "Ajouter une organisation", create: "Créer l’organisation", edit: "Modifier", editTitle: "Modifier — {name}", name: "Nom de l’organisation", typeLabel: "Type d’organisation", cityHint: "Ville du siège", created: "Organisation créée", updated: "Organisation mise à jour", none: "Aucune organisation", noHospitals: "Aucun hôpital", nextStep: "Ajoutez ensuite ses hôpitaux depuis la page Hôpitaux.", errName: "Au moins 3 caractères", errNameTaken: "Une organisation porte déjà ce nom", errStale: "Cette organisation a été modifiée entre-temps. Fermez et rouvrez la fiche.", tabOrgs: 'Organisations', tabContact: 'Demandes de contact', suspendTitle: 'Suspendre {name} ?', suspendBody: 'Tous les comptes de cette organisation perdront immédiatement l’accès. Les données sont conservées.', suspended: 'Organisation suspendue', reactivated: 'Organisation réactivée', contactNote: 'Demandes reçues depuis le formulaire du site public.', open: 'À traiter', all: 'Toutes', noRequests: 'Aucune demande', received: 'Reçue le', organization: 'Organisation', profile: 'Profil', state: 'État', handled: 'Traitée', toHandle: 'À traiter', handledDone: 'Demande marquée comme traitée', reply: 'Répondre', markHandled: 'Marquer comme traitée', status: { ACTIVE: 'Active', SUSPENDED: 'Suspendue' }, type: { PUBLIC_HOSPITAL_GROUP: 'Groupe hospitalier public', UNIVERSITY_HOSPITAL: 'Centre hospitalier universitaire', PRIVATE_CLINIC: 'Clinique privée', LABORATORY: 'Laboratoire' }, role: { ETABLISSEMENT: 'Établissement de santé', PROFESSIONNEL: 'Professionnel de santé', INSTITUTION: 'Institution publique', PARTENAIRE_TECHNIQUE: 'Partenaire technique', AUTRE: 'Autre' } },
  navGroup: { work: 'Activité', care: 'Soins', management: 'Pilotage' },
  nav: { hospitals: "Hôpitaux", consultations: 'Consultations', reports: 'Rapports' },
  common: { all: 'Tout', years: 'ans' },
  table: { range: '{from}–{to} sur {total}' },
  search: { placeholder: 'Rechercher un patient — nom, Medical ID, téléphone', none: 'Aucun patient trouvé dans votre établissement', openDirectory: 'Ouvrir l\'annuaire des patients avec cette recherche' },
  identify: { short: 'Identifier' },
  notifications: { readAll: 'Tout marquer comme lu' },
  access: {
    NONE: 'Aucun accès', ADMINISTRATIVE: 'Accès administratif', CLINICAL: 'Accès clinique', EMERGENCY: 'Accès d\'urgence', SELF: 'Mon dossier',
    basis: { CARE_RELATIONSHIP: 'relation de soins', ACCESS_GRANT: 'autorisation', EMERGENCY_ACCESS: 'urgence tracée', NETWORK_CONSENT: 'consentement réseau', ORGANIZATION_CONSENT: 'consentement établissement', SELF: 'patient', NO_CARE_RELATIONSHIP: 'aucune relation de soins' },
  },
  admin: {
    dashboardTitle: 'Pilotage de l\'établissement', platformTitle: 'Supervision de la plateforme', alerts: 'Alertes opérationnelles', noAlerts: 'Aucune alerte opérationnelle.', recentActivity: 'Activité administrative récente',
    labTat: 'Délai moyen demande → validation des examens : {h} h (30 j)',
    kpi: { patients: 'Patients suivis', patientsHint: 'Relation de soins active', professionals: 'Professionnels actifs', consultations: 'Consultations', last30: '30 derniers jours', discharged30: 'sorties sur 30 j', occupancy: 'Occupation des lits', accounts: 'Comptes actifs', auditEvents: 'Événements d\'audit' },
    charts: { admitted: 'Admissions', discharged: 'Sorties', doctors: 'médecins', nurses: 'infirmiers', consultations: 'Consultations par jour', admissions: 'Admissions et sorties', weeks: '12 dernières semaines', departments: 'Activité par service', medadmin: 'Administrations médicamenteuses — 7 jours' },
    alert: { OVERDUE_DOSES: 'Doses en retard de plus d\'une heure', STALE_LAB_ORDERS: 'Demandes d\'examens non traitées depuis 4 h', EMERGENCY_REVIEW: 'Accès d\'urgence à revoir', BEDS_OUT_OF_SERVICE: 'Lits hors service' },
  },
  staffx: { search: 'Nom, e-mail ou service', all: 'Tous', other: 'Autres rôles', none: 'Aucun membre ne correspond', deactivateBody: 'Le compte ne pourra plus se connecter. Son historique et ses actes restent conservés.', deactivated: 'Compte désactivé', reactivated: 'Compte réactivé' },
  admx: { recentDischarges: 'Sorties récentes', dischargeBody: 'Le lit passera en nettoyage et le séjour sera clôturé. Rédigez le compte rendu de sortie depuis le dossier du patient.' },
  hosp: { title: "Hôpitaux", subtitle: "Gestion des établissements de la plateforme — aucune donnée clinique n’est accessible depuis cet espace.", add: "Ajouter un hôpital", create: "Créer l’hôpital", edit: "Modifier", editTitle: "Modifier — {name}", search: "Nom, identifiant ou ville", none: "Aucun hôpital ne correspond", name: "Nom de l’établissement", code: "Identifiant", codeHint: "Unique, 3 à 20 caractères (A–Z, 0–9, -). Exemple : CHU-OUJ", typeLabel: "Type d’établissement", organization: "Organisation", orgHint: "Changement refusé si l’établissement a déjà du personnel ou une activité.", statusLabel: "Statut", statusHint: "Suspendu ou fermé : le personnel ne peut plus s’y connecter ; les dossiers sont conservés.", address: "Adresse", city: "Ville", region: "Région", phone: "Téléphone", email: "E-mail de contact", contact: "Contact", size: "Capacité", sizeValue: "{d} services · {b} lits · {s} pers.", withAdmin: "Créer le premier compte administrateur", withAdminHint: "Optionnel. L’administrateur gère ensuite le personnel et les services de son seul établissement.", adminName: "Nom complet", adminEmail: "E-mail", adminPassword: "Mot de passe temporaire", created: "Hôpital créé", updated: "Hôpital mis à jour", confirmTitle: "Confirmer la modification de {name}", confirmStatus: "Le statut passera à « {status} » : le personnel de cet établissement ne pourra plus se connecter.", confirmOrg: "L’établissement sera rattaché à une autre organisation.", type: { CHU: "Centre hospitalier universitaire", CHR: "Centre hospitalier régional", CHP: "Centre hospitalier provincial", HOPITAL_PUBLIC: "Hôpital public", CLINIQUE_PRIVEE: "Clinique privée", CENTRE_SANTE: "Centre de santé" }, status: { ACTIVE: "Opérationnel", LIMITED: "Activité réduite", SUSPENDED: "Suspendu", CLOSED: "Fermé" }, err: { required: "Champ obligatoire", name: "Au moins 3 caractères", code: "3 à 20 caractères : lettres majuscules, chiffres ou tiret", address: "Adresse trop courte", phone: "Numéro marocain attendu (+212… ou 0…)", email: "Adresse e-mail invalide", password: "10 caractères minimum, avec majuscule, minuscule et chiffre", codeTaken: "Cet identifiant est déjà utilisé", emailTaken: "Un compte utilise déjà cet e-mail", hasActivity: "Impossible : l’établissement a déjà du personnel ou une activité", stale: "Cet hôpital a été modifié entre-temps. Fermez et rouvrez la fiche pour voir la dernière version." } },
  auditCat: { all: "Toutes les actions", access: "Accès aux dossiers", clinical: "Actes cliniques", security: "Sécurité et connexions", admin: "Administration", filter: "Catégorie", search: "Filtrer par auteur", patient: "Patient" },
  auditAction: {
    MEDICATION_ADMINISTRATION_RECORDED: "Administration enregistrée", ENCOUNTER_COMPLETED: "Consultation signée", ENCOUNTER_CREATED: "Consultation ouverte", ENCOUNTER_UPDATED: "Consultation modifiée", LAB_ORDER_CREATED: "Demande d'examens", LAB_RESULT_ENTERED: "Résultat saisi", LAB_RESULT_VALIDATED: "Résultat validé", PRESCRIPTION_CREATED: "Ordonnance signée", PRESCRIPTION_CANCELLED: "Ordonnance annulée", PATIENT_RECORD_ACCESS: "Consultation du dossier", PATIENT_HEADER_VIEWED: "Consultation de l'identité", PATIENT_IDENTIFIED_QR: "Identification par QR", PATIENT_IDENTIFIED_NFC: "Identification par NFC", PATIENT_IDENTIFIED_MEDICAL_ID: "Identification par Medical ID", IDENTIFICATION_FAILED: "Identification échouée", PATIENT_SEARCH: "Recherche de patient", PATIENT_DIRECTORY_VIEWED: "Annuaire consulté", LOGIN_SUCCESS: "Connexion", LOGIN_FAILED: "Connexion refusée", DEMO_LOGIN: "Connexion de démonstration", LOGOUT: "Déconnexion", REAUTH_FAILED: "Ré-authentification refusée", REFRESH_TOKEN_REUSE: "Réutilisation de jeton détectée", EMERGENCY_ACCESS_REVIEWED: "Accès d'urgence revu", EMERGENCY_SUMMARY_VIEWED: "Résumé d'urgence consulté", OBSERVATION_CREATED: "Constantes saisies", DOCUMENT_UPLOADED: "Document ajouté", MEDICAL_RECORD_EXPORTED: "Document téléchargé", MEDICAL_RECORD_AMENDED: "Dossier rectifié", CONSENT_CHANGED: "Consentement modifié", DOCTOR_WORKSPACE_VIEWED: "Espace médecin consulté", NURSING_WORKSPACE_VIEWED: "Poste de soins consulté", MEDICATION_WORKLIST_VIEWED: "Plan d'administration consulté", AUDIT_LOG_VIEWED: "Journal d'audit consulté", CONTACT_REQUESTS_VIEWED: "Demandes de contact consultées", CONTACT_REQUEST_HANDLED: "Demande de contact traitée", APPOINTMENT_BOOKED: "Rendez-vous pris", APPOINTMENT_CANCELLED: "Rendez-vous annulé", APPOINTMENT_CHECKED_IN: "Arrivée enregistrée", AI_ASSISTANT_QUERY: "Question à l'assistant", DISCHARGE_SUMMARY_WRITTEN: "Compte rendu de sortie", ROOM_CREATED: "Chambre créée",
    PATIENT_REGISTERED: 'Patient enregistré', PATIENT_ADMITTED: 'Admission', PATIENT_DISCHARGED: 'Sortie', STAFF_MEMBER_ADDED: 'Membre du personnel ajouté', PERMISSIONS_CHANGED: 'Droits modifiés',
    NFC_CARD_ISSUED: 'Carte NFC émise', NFC_CARD_REVOKED: 'Carte NFC révoquée', EMERGENCY_ACCESS_GRANTED: 'Accès d\'urgence ouvert', DEPARTMENT_CREATED: 'Service créé', BED_STATUS_CHANGED: 'Statut de lit modifié',
  },
  directory: {
    title: 'Patients', count: '{n} patients suivis par l\'établissement', searchPlaceholder: 'Nom, Medical ID ou téléphone', admitted: 'Hospitalisés', outpatient: 'Externe', allDepartments: 'Tous les services',
    ageSex: 'Âge · sexe', coverage: 'Couverture', stay: 'Séjour', lastVisit: 'Dernière visite', none: 'Aucun patient ne correspond', noneHint: 'Modifiez les filtres ou enregistrez un nouveau patient.',
    age: { all: 'Tous âges', child: 'Enfants (< 18)', adult: 'Adultes (18–64)', senior: '65 ans et plus' },
    sort: { name: 'Tri : nom', recent: 'Tri : activité récente', age: 'Tri : âge' },
  },
  doctor: {
    agenda: 'Agenda du jour', openConsultations: '{n} consultation(s) en cours', resume: 'Reprendre', inpatientsSub: 'Patients hospitalisés dont vous êtes le médecin responsable', stable: 'Pas d\'alerte',
    toValidate: 'Résultats à valider', nothingToValidate: 'Aucun résultat en attente de validation', abnormal: 'anormal(aux)', recentConsultations: 'Consultations récentes',
  },
  consult: { subtitle: 'Vos consultations, de la plus récente à la plus ancienne', hint: 'Une consultation en cours peut être poursuivie depuis l\'application mobile ; les modifications sont synchronisées.' },
  nurse: {
    title: 'Tableau de soins', identifyBedside: 'Identifier au lit du patient', tasks: 'Soins à réaliser', ward: 'Patients du service', noTasks: 'Aucun soin en attente pour le moment.',
    task: { DOSE: 'Médicaments', VITALS: 'Constantes', LAB_SAMPLE: 'Prélèvements', NURSING_NOTE: 'Transmissions' },
    action: { DOSE: 'Administrer', VITALS: 'Relever', LAB_SAMPLE: 'Voir la demande', NURSING_NOTE: 'Rédiger' },
  },
  reception: { title: 'Accueil', expected: 'Patients attendus', waiting: 'En salle d\'attente', beds: 'Lits disponibles par service' },
  overview: { trends: 'Évolution des constantes', trendsSub: '12 derniers relevés', normal: 'Normes', problems: 'Diagnostics actifs', latestResults: 'Derniers résultats validés', history: 'Antécédents' },
  history: { CHRONIC: 'Pathologies chroniques', SURGICAL_HISTORY: 'Antécédents chirurgicaux', FAMILY_HISTORY: 'Antécédents familiaux', RISK_FACTOR: 'Facteurs de risque' },
  severity: { LOW: 'Faible', MODERATE: 'Modérée', HIGH: 'Élevée', CRITICAL: 'Critique' },
  encounterType: { CONSULTATION: 'Consultation', FOLLOW_UP: 'Suivi', EMERGENCY: 'Urgence', INPATIENT: 'Hospitalisation' },
  vitalsShort: { HEART_RATE: 'FC', SYSTOLIC_BP: 'PAS', DIASTOLIC_BP: 'PAD', TEMPERATURE: 'T°', RESPIRATORY_RATE: 'FR', SPO2: 'SpO₂', GLUCOSE: 'Glyc.', WEIGHT: 'Poids', PAIN_SCORE: 'EVA' },
  rail: { activeTreatment: 'Traitement en cours', noTreatment: 'Aucun traitement actif', stay: 'Séjour', identity: 'Identification & contacts' },
  timeline: { cat: { clinical: 'Clinique', medication: 'Médicaments', laboratory: 'Laboratoire', nursing: 'Soins infirmiers', stay: 'Séjours & administratif' } },
  services: { title: 'Services hospitaliers', subtitle: 'Organisation, encadrement et capacité d\'accueil', addRoom: 'Ajouter une chambre', floor: 'Étage', noBeds: 'Service sans lits d\'hospitalisation', ext: 'poste {n}' },
  reports: { title: 'Rapports d\'activité', export: 'Exporter (CSV)', admissions: 'Admissions', discharges: 'Sorties', los: 'DMS (jours)', noShow: 'Absences', total: 'Total', note: 'Données agrégées par service, sans information clinique nominative. DMS : durée moyenne de séjour.' },
};

export const enExt: Widen<typeof frExt> = {
  mx: enMx,
  nfcx: enNfc,
  orgs: { add: "Add an organization", create: "Create organization", edit: "Edit", editTitle: "Edit — {name}", name: "Organization name", typeLabel: "Organization type", cityHint: "Head office city", created: "Organization created", updated: "Organization updated", none: "No organizations", noHospitals: "No hospital", nextStep: "Then add its hospitals from the Hospitals page.", errName: "At least 3 characters", errNameTaken: "An organization already has this name", errStale: "This organization was modified meanwhile. Close and reopen it.", tabOrgs: 'Organizations', tabContact: 'Contact requests', suspendTitle: 'Suspend {name}?', suspendBody: 'All accounts in this organization will lose access immediately. Data is retained.', suspended: 'Organization suspended', reactivated: 'Organization reactivated', contactNote: 'Requests received from the public website form.', open: 'To handle', all: 'All', noRequests: 'No requests', received: 'Received', organization: 'Organization', profile: 'Profile', state: 'State', handled: 'Handled', toHandle: 'To handle', handledDone: 'Request marked as handled', reply: 'Reply', markHandled: 'Mark as handled', status: { ACTIVE: 'Active', SUSPENDED: 'Suspended' }, type: { PUBLIC_HOSPITAL_GROUP: 'Public hospital group', UNIVERSITY_HOSPITAL: 'University hospital', PRIVATE_CLINIC: 'Private clinic', LABORATORY: 'Laboratory' }, role: { ETABLISSEMENT: 'Healthcare facility', PROFESSIONNEL: 'Healthcare professional', INSTITUTION: 'Public institution', PARTENAIRE_TECHNIQUE: 'Technical partner', AUTRE: 'Other' } },
  navGroup: { work: 'Activity', care: 'Care', management: 'Management' },
  nav: { hospitals: "Hospitals", consultations: 'Consultations', reports: 'Reports' },
  common: { all: 'All', years: 'y' },
  table: { range: '{from}–{to} of {total}' },
  search: { placeholder: 'Search a patient — name, Medical ID, phone', none: 'No patient found in your facility', openDirectory: 'Open the patient directory with this search' },
  identify: { short: 'Identify' },
  notifications: { readAll: 'Mark all as read' },
  access: {
    NONE: 'No access', ADMINISTRATIVE: 'Administrative access', CLINICAL: 'Clinical access', EMERGENCY: 'Emergency access', SELF: 'My record',
    basis: { CARE_RELATIONSHIP: 'care relationship', ACCESS_GRANT: 'access grant', EMERGENCY_ACCESS: 'audited emergency', NETWORK_CONSENT: 'network consent', ORGANIZATION_CONSENT: 'facility consent', SELF: 'patient', NO_CARE_RELATIONSHIP: 'no care relationship' },
  },
  admin: {
    dashboardTitle: 'Facility management', platformTitle: 'Platform oversight', alerts: 'Operational alerts', noAlerts: 'No operational alert.', recentActivity: 'Recent administrative activity',
    labTat: 'Average lab request → validation time: {h} h (30 d)',
    kpi: { patients: 'Patients followed', patientsHint: 'Active care relationship', professionals: 'Active professionals', consultations: 'Consultations', last30: 'Last 30 days', discharged30: 'discharges in 30 d', occupancy: 'Bed occupancy', accounts: 'Active accounts', auditEvents: 'Audit events' },
    charts: { admitted: 'Admissions', discharged: 'Discharges', doctors: 'doctors', nurses: 'nurses', consultations: 'Consultations per day', admissions: 'Admissions and discharges', weeks: 'Last 12 weeks', departments: 'Activity by department', medadmin: 'Medication administrations — 7 days' },
    alert: { OVERDUE_DOSES: 'Doses overdue by more than one hour', STALE_LAB_ORDERS: 'Lab requests untouched for 4 h', EMERGENCY_REVIEW: 'Emergency accesses to review', BEDS_OUT_OF_SERVICE: 'Beds out of service' },
  },
  staffx: { search: 'Name, email or department', all: 'All', other: 'Other roles', none: 'No matching staff member', deactivateBody: 'The account will no longer be able to sign in. Its history and records are kept.', deactivated: 'Account deactivated', reactivated: 'Account reactivated' },
  admx: { recentDischarges: 'Recent discharges', dischargeBody: 'The bed will be set to cleaning and the stay closed. Write the discharge summary from the patient record.' },
  hosp: { title: "Hospitals", subtitle: "Platform facility management — no clinical data is accessible from here.", add: "Add a hospital", create: "Create hospital", edit: "Edit", editTitle: "Edit — {name}", search: "Name, identifier or city", none: "No matching hospital", name: "Facility name", code: "Identifier", codeHint: "Unique, 3–20 characters (A–Z, 0–9, -). Example: CHU-OUJ", typeLabel: "Facility type", organization: "Organization", orgHint: "Refused if the facility already has staff or activity.", statusLabel: "Status", statusHint: "Suspended or closed: staff can no longer sign in there; records are kept.", address: "Address", city: "City", region: "Region", phone: "Phone", email: "Contact e-mail", contact: "Contact", size: "Capacity", sizeValue: "{d} depts · {b} beds · {s} staff", withAdmin: "Create the first administrator account", withAdminHint: "Optional. The administrator then manages staff and departments of this facility only.", adminName: "Full name", adminEmail: "E-mail", adminPassword: "Temporary password", created: "Hospital created", updated: "Hospital updated", confirmTitle: "Confirm changes to {name}", confirmStatus: "Status will become \"{status}\": staff of this facility will no longer be able to sign in.", confirmOrg: "The facility will be attached to another organization.", type: { CHU: "University hospital", CHR: "Regional hospital", CHP: "Provincial hospital", HOPITAL_PUBLIC: "Public hospital", CLINIQUE_PRIVEE: "Private clinic", CENTRE_SANTE: "Health centre" }, status: { ACTIVE: "Operational", LIMITED: "Reduced activity", SUSPENDED: "Suspended", CLOSED: "Closed" }, err: { required: "Required", name: "At least 3 characters", code: "3–20 characters: capital letters, digits or hyphen", address: "Address too short", phone: "Moroccan number expected (+212… or 0…)", email: "Invalid e-mail address", password: "At least 10 characters with upper-case, lower-case and a digit", codeTaken: "This identifier is already used", emailTaken: "An account already uses this e-mail", hasActivity: "Not possible: the facility already has staff or activity", stale: "This hospital was modified meanwhile. Close and reopen it to see the latest version." } },
  auditCat: { all: "All actions", access: "Record access", clinical: "Clinical acts", security: "Security & sign-ins", admin: "Administration", filter: "Category", search: "Filter by author", patient: "Patient" },
  auditAction: {
    MEDICATION_ADMINISTRATION_RECORDED: "Administration recorded", ENCOUNTER_COMPLETED: "Consultation signed", ENCOUNTER_CREATED: "Consultation opened", ENCOUNTER_UPDATED: "Consultation updated", LAB_ORDER_CREATED: "Lab request", LAB_RESULT_ENTERED: "Result entered", LAB_RESULT_VALIDATED: "Result validated", PRESCRIPTION_CREATED: "Prescription signed", PRESCRIPTION_CANCELLED: "Prescription cancelled", PATIENT_RECORD_ACCESS: "Record viewed", PATIENT_HEADER_VIEWED: "Identity viewed", PATIENT_IDENTIFIED_QR: "Identified by QR", PATIENT_IDENTIFIED_NFC: "Identified by NFC", PATIENT_IDENTIFIED_MEDICAL_ID: "Identified by Medical ID", IDENTIFICATION_FAILED: "Identification failed", PATIENT_SEARCH: "Patient search", PATIENT_DIRECTORY_VIEWED: "Directory viewed", LOGIN_SUCCESS: "Sign-in", LOGIN_FAILED: "Sign-in refused", DEMO_LOGIN: "Demo sign-in", LOGOUT: "Sign-out", REAUTH_FAILED: "Re-authentication refused", REFRESH_TOKEN_REUSE: "Token reuse detected", EMERGENCY_ACCESS_REVIEWED: "Emergency access reviewed", EMERGENCY_SUMMARY_VIEWED: "Emergency summary viewed", OBSERVATION_CREATED: "Vitals recorded", DOCUMENT_UPLOADED: "Document added", MEDICAL_RECORD_EXPORTED: "Document downloaded", MEDICAL_RECORD_AMENDED: "Record amended", CONSENT_CHANGED: "Consent changed", DOCTOR_WORKSPACE_VIEWED: "Doctor workspace viewed", NURSING_WORKSPACE_VIEWED: "Nursing station viewed", MEDICATION_WORKLIST_VIEWED: "Administration plan viewed", AUDIT_LOG_VIEWED: "Audit log viewed", CONTACT_REQUESTS_VIEWED: "Contact requests viewed", CONTACT_REQUEST_HANDLED: "Contact request handled", APPOINTMENT_BOOKED: "Appointment booked", APPOINTMENT_CANCELLED: "Appointment cancelled", APPOINTMENT_CHECKED_IN: "Check-in recorded", AI_ASSISTANT_QUERY: "Assistant question", DISCHARGE_SUMMARY_WRITTEN: "Discharge summary", ROOM_CREATED: "Room created",
    PATIENT_REGISTERED: 'Patient registered', PATIENT_ADMITTED: 'Admission', PATIENT_DISCHARGED: 'Discharge', STAFF_MEMBER_ADDED: 'Staff member added', PERMISSIONS_CHANGED: 'Permissions changed',
    NFC_CARD_ISSUED: 'NFC card issued', NFC_CARD_REVOKED: 'NFC card revoked', EMERGENCY_ACCESS_GRANTED: 'Emergency access opened', DEPARTMENT_CREATED: 'Department created', BED_STATUS_CHANGED: 'Bed status changed',
  },
  directory: {
    title: 'Patients', count: '{n} patients followed by the facility', searchPlaceholder: 'Name, Medical ID or phone', admitted: 'Inpatients', outpatient: 'Outpatient', allDepartments: 'All departments',
    ageSex: 'Age · sex', coverage: 'Coverage', stay: 'Stay', lastVisit: 'Last visit', none: 'No patient matches', noneHint: 'Change the filters or register a new patient.',
    age: { all: 'All ages', child: 'Children (< 18)', adult: 'Adults (18–64)', senior: '65 and over' },
    sort: { name: 'Sort: name', recent: 'Sort: recent activity', age: 'Sort: age' },
  },
  doctor: {
    agenda: "Today's agenda", openConsultations: '{n} consultation(s) in progress', resume: 'Resume', inpatientsSub: 'Inpatients under your responsibility', stable: 'No alert',
    toValidate: 'Results to validate', nothingToValidate: 'No result awaiting validation', abnormal: 'abnormal', recentConsultations: 'Recent consultations',
  },
  consult: { subtitle: 'Your consultations, newest first', hint: 'A consultation in progress can be continued from the mobile app; changes are synchronised.' },
  nurse: {
    title: 'Care board', identifyBedside: 'Identify at the bedside', tasks: 'Care to perform', ward: 'Ward patients', noTasks: 'No pending care right now.',
    task: { DOSE: 'Medication', VITALS: 'Vital signs', LAB_SAMPLE: 'Samples', NURSING_NOTE: 'Hand-over notes' },
    action: { DOSE: 'Administer', VITALS: 'Record', LAB_SAMPLE: 'View request', NURSING_NOTE: 'Write' },
  },
  reception: { title: 'Front desk', expected: 'Expected patients', waiting: 'In the waiting room', beds: 'Available beds by department' },
  overview: { trends: 'Vital sign trends', trendsSub: 'Last 12 readings', normal: 'Normal', problems: 'Active diagnoses', latestResults: 'Latest validated results', history: 'Medical history' },
  history: { CHRONIC: 'Chronic conditions', SURGICAL_HISTORY: 'Surgical history', FAMILY_HISTORY: 'Family history', RISK_FACTOR: 'Risk factors' },
  severity: { LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High', CRITICAL: 'Critical' },
  encounterType: { CONSULTATION: 'Consultation', FOLLOW_UP: 'Follow-up', EMERGENCY: 'Emergency', INPATIENT: 'Inpatient stay' },
  vitalsShort: { HEART_RATE: 'HR', SYSTOLIC_BP: 'SBP', DIASTOLIC_BP: 'DBP', TEMPERATURE: 'T°', RESPIRATORY_RATE: 'RR', SPO2: 'SpO₂', GLUCOSE: 'Gluc.', WEIGHT: 'Weight', PAIN_SCORE: 'Pain' },
  rail: { activeTreatment: 'Current treatment', noTreatment: 'No active treatment', stay: 'Stay', identity: 'Identification & contacts' },
  timeline: { cat: { clinical: 'Clinical', medication: 'Medication', laboratory: 'Laboratory', nursing: 'Nursing', stay: 'Stays & admin' } },
  services: { title: 'Hospital departments', subtitle: 'Organisation, leadership and capacity', addRoom: 'Add a room', floor: 'Floor', noBeds: 'Department without inpatient beds', ext: 'ext. {n}' },
  reports: { title: 'Activity reports', export: 'Export (CSV)', admissions: 'Admissions', discharges: 'Discharges', los: 'ALOS (days)', noShow: 'No-shows', total: 'Total', note: 'Aggregated per department, no identifiable clinical information. ALOS: average length of stay.' },
};

export const arExt: Widen<typeof frExt> = {
  mx: arMx,
  nfcx: arNfc,
  orgs: { add: "إضافة منظمة", create: "إنشاء المنظمة", edit: "تعديل", editTitle: "تعديل — {name}", name: "اسم المنظمة", typeLabel: "نوع المنظمة", cityHint: "مدينة المقر", created: "تم إنشاء المنظمة", updated: "تم تحديث المنظمة", none: "لا توجد منظمات", noHospitals: "لا يوجد مستشفى", nextStep: "أضف بعد ذلك مستشفياتها من صفحة المستشفيات.", errName: "3 أحرف على الأقل", errNameTaken: "توجد منظمة بهذا الاسم", errStale: "تم تعديل هذه المنظمة في الأثناء. أغلق البطاقة وأعد فتحها.", tabOrgs: 'المؤسسات', tabContact: 'طلبات التواصل', suspendTitle: 'تعليق {name}؟', suspendBody: 'ستفقد جميع حسابات هذه المؤسسة الوصول فورًا. تُحفظ البيانات.', suspended: 'تم تعليق المؤسسة', reactivated: 'تمت إعادة تفعيل المؤسسة', contactNote: 'الطلبات الواردة من استمارة الموقع العام.', open: 'قيد المعالجة', all: 'الكل', noRequests: 'لا توجد طلبات', received: 'تاريخ الاستلام', organization: 'المؤسسة', profile: 'الصفة', state: 'الحالة', handled: 'تمت المعالجة', toHandle: 'للمعالجة', handledDone: 'تم وضع علامة معالجة', reply: 'الرد', markHandled: 'وضع علامة معالجة', status: { ACTIVE: 'نشطة', SUSPENDED: 'معلقة' }, type: { PUBLIC_HOSPITAL_GROUP: 'مجموعة استشفائية عمومية', UNIVERSITY_HOSPITAL: 'مركز استشفائي جامعي', PRIVATE_CLINIC: 'مصحة خاصة', LABORATORY: 'مختبر' }, role: { ETABLISSEMENT: 'مؤسسة صحية', PROFESSIONNEL: 'مهني صحة', INSTITUTION: 'مؤسسة عمومية', PARTENAIRE_TECHNIQUE: 'شريك تقني', AUTRE: 'أخرى' } },
  navGroup: { work: 'النشاط', care: 'العلاجات', management: 'التدبير' },
  nav: { hospitals: "المستشفيات", consultations: 'الاستشارات', reports: 'التقارير' },
  common: { all: 'الكل', years: 'سنة' },
  table: { range: '{from}–{to} من {total}' },
  search: { placeholder: 'ابحث عن مريض — الاسم، المعرّف الطبي، الهاتف', none: 'لم يتم العثور على أي مريض في مؤسستك', openDirectory: 'فتح دليل المرضى بهذا البحث' },
  identify: { short: 'تعريف' },
  notifications: { readAll: 'تحديد الكل كمقروء' },
  access: {
    NONE: 'لا ولوج', ADMINISTRATIVE: 'ولوج إداري', CLINICAL: 'ولوج سريري', EMERGENCY: 'ولوج الطوارئ', SELF: 'ملفي',
    basis: { CARE_RELATIONSHIP: 'علاقة علاج', ACCESS_GRANT: 'إذن', EMERGENCY_ACCESS: 'طوارئ مسجلة', NETWORK_CONSENT: 'موافقة الشبكة', ORGANIZATION_CONSENT: 'موافقة المؤسسة', SELF: 'المريض', NO_CARE_RELATIONSHIP: 'لا توجد علاقة علاج' },
  },
  admin: {
    dashboardTitle: 'تدبير المؤسسة', platformTitle: 'الإشراف على المنصة', alerts: 'تنبيهات تشغيلية', noAlerts: 'لا توجد تنبيهات تشغيلية.', recentActivity: 'النشاط الإداري الأخير',
    labTat: 'متوسط مدة الطلب ← المصادقة على التحاليل: {h} ساعة (30 يومًا)',
    kpi: { patients: 'المرضى المتابَعون', patientsHint: 'علاقة علاج نشطة', professionals: 'المهنيون النشطون', consultations: 'الاستشارات', last30: 'آخر 30 يومًا', discharged30: 'حالات خروج خلال 30 يومًا', occupancy: 'نسبة شغل الأسرّة', accounts: 'الحسابات النشطة', auditEvents: 'أحداث التدقيق' },
    charts: { admitted: 'الدخول', discharged: 'الخروج', doctors: 'أطباء', nurses: 'ممرضون', consultations: 'الاستشارات يوميًا', admissions: 'الدخول والخروج', weeks: 'آخر 12 أسبوعًا', departments: 'النشاط حسب المصلحة', medadmin: 'إعطاء الأدوية — 7 أيام' },
    alert: { OVERDUE_DOSES: 'جرعات متأخرة لأكثر من ساعة', STALE_LAB_ORDERS: 'طلبات تحاليل لم تُعالج منذ 4 ساعات', EMERGENCY_REVIEW: 'ولوجات طوارئ للمراجعة', BEDS_OUT_OF_SERVICE: 'أسرّة خارج الخدمة' },
  },
  staffx: { search: 'الاسم أو البريد أو المصلحة', all: 'الكل', other: 'أدوار أخرى', none: 'لا يوجد عضو مطابق', deactivateBody: 'لن يتمكن الحساب من تسجيل الدخول. يُحتفظ بسجله وأعماله.', deactivated: 'تم تعطيل الحساب', reactivated: 'تمت إعادة تفعيل الحساب' },
  admx: { recentDischarges: 'حالات الخروج الأخيرة', dischargeBody: 'سيتحول السرير إلى التنظيف وستُغلق الإقامة. اكتب تقرير الخروج من ملف المريض.' },
  hosp: { title: "المستشفيات", subtitle: "تدبير مؤسسات المنصة — لا يمكن الوصول إلى أي معطيات سريرية من هنا.", add: "إضافة مستشفى", create: "إنشاء المستشفى", edit: "تعديل", editTitle: "تعديل — {name}", search: "الاسم أو المعرّف أو المدينة", none: "لا يوجد مستشفى مطابق", name: "اسم المؤسسة", code: "المعرّف", codeHint: "فريد، من 3 إلى 20 حرفًا (A–Z، 0–9، -). مثال: CHU-OUJ", typeLabel: "نوع المؤسسة", organization: "المنظمة", orgHint: "يُرفض التغيير إذا كان للمؤسسة موظفون أو نشاط.", statusLabel: "الحالة", statusHint: "معلقة أو مغلقة: لا يمكن للموظفين الدخول إليها؛ تُحفظ الملفات.", address: "العنوان", city: "المدينة", region: "الجهة", phone: "الهاتف", email: "البريد الإلكتروني", contact: "التواصل", size: "السعة", sizeValue: "{d} مصالح · {b} أسرّة · {s} موظفين", withAdmin: "إنشاء أول حساب مسؤول", withAdminHint: "اختياري. يدبّر المسؤول بعد ذلك موظفي ومصالح هذه المؤسسة فقط.", adminName: "الاسم الكامل", adminEmail: "البريد الإلكتروني", adminPassword: "كلمة مرور مؤقتة", created: "تم إنشاء المستشفى", updated: "تم تحديث المستشفى", confirmTitle: "تأكيد تعديل {name}", confirmStatus: "ستصبح الحالة «{status}»: لن يتمكن موظفو هذه المؤسسة من الدخول.", confirmOrg: "ستُلحق المؤسسة بمنظمة أخرى.", type: { CHU: "مركز استشفائي جامعي", CHR: "مركز استشفائي جهوي", CHP: "مركز استشفائي إقليمي", HOPITAL_PUBLIC: "مستشفى عمومي", CLINIQUE_PRIVEE: "مصحة خاصة", CENTRE_SANTE: "مركز صحي" }, status: { ACTIVE: "عاملة", LIMITED: "نشاط محدود", SUSPENDED: "معلقة", CLOSED: "مغلقة" }, err: { required: "حقل إلزامي", name: "3 أحرف على الأقل", code: "من 3 إلى 20 حرفًا: أحرف كبيرة أو أرقام أو شرطة", address: "العنوان قصير جدًا", phone: "رقم مغربي مطلوب (+212… أو 0…)", email: "بريد إلكتروني غير صالح", password: "10 أحرف على الأقل مع حرف كبير وصغير ورقم", codeTaken: "هذا المعرّف مستعمل", emailTaken: "حساب يستعمل هذا البريد", hasActivity: "غير ممكن: للمؤسسة موظفون أو نشاط", stale: "تم تعديل هذا المستشفى في الأثناء. أغلق البطاقة وأعد فتحها." } },
  auditCat: { all: "كل العمليات", access: "الوصول إلى الملفات", clinical: "أعمال سريرية", security: "الأمان والدخول", admin: "الإدارة", filter: "الفئة", search: "تصفية حسب المستخدم", patient: "المريض" },
  auditAction: {
    MEDICATION_ADMINISTRATION_RECORDED: "تسجيل إعطاء دواء", ENCOUNTER_COMPLETED: "توقيع استشارة", ENCOUNTER_CREATED: "فتح استشارة", ENCOUNTER_UPDATED: "تعديل استشارة", LAB_ORDER_CREATED: "طلب تحاليل", LAB_RESULT_ENTERED: "إدخال نتيجة", LAB_RESULT_VALIDATED: "مصادقة نتيجة", PRESCRIPTION_CREATED: "توقيع وصفة", PRESCRIPTION_CANCELLED: "إلغاء وصفة", PATIENT_RECORD_ACCESS: "الاطلاع على الملف", PATIENT_HEADER_VIEWED: "الاطلاع على الهوية", PATIENT_IDENTIFIED_QR: "تعرف عبر QR", PATIENT_IDENTIFIED_NFC: "تعرف عبر NFC", PATIENT_IDENTIFIED_MEDICAL_ID: "تعرف عبر المعرّف الطبي", IDENTIFICATION_FAILED: "فشل التعرف", PATIENT_SEARCH: "بحث عن مريض", PATIENT_DIRECTORY_VIEWED: "الاطلاع على الدليل", LOGIN_SUCCESS: "تسجيل الدخول", LOGIN_FAILED: "رفض الدخول", DEMO_LOGIN: "دخول تجريبي", LOGOUT: "تسجيل الخروج", REAUTH_FAILED: "رفض إعادة المصادقة", REFRESH_TOKEN_REUSE: "رصد إعادة استخدام رمز", EMERGENCY_ACCESS_REVIEWED: "مراجعة وصول طارئ", EMERGENCY_SUMMARY_VIEWED: "الاطلاع على ملخص الطوارئ", OBSERVATION_CREATED: "تسجيل علامات حيوية", DOCUMENT_UPLOADED: "إضافة وثيقة", MEDICAL_RECORD_EXPORTED: "تنزيل وثيقة", MEDICAL_RECORD_AMENDED: "تصحيح الملف", CONSENT_CHANGED: "تغيير الموافقة", DOCTOR_WORKSPACE_VIEWED: "الاطلاع على فضاء الطبيب", NURSING_WORKSPACE_VIEWED: "الاطلاع على مركز العلاج", MEDICATION_WORKLIST_VIEWED: "الاطلاع على خطة الإعطاء", AUDIT_LOG_VIEWED: "الاطلاع على سجل التدقيق", CONTACT_REQUESTS_VIEWED: "الاطلاع على طلبات التواصل", CONTACT_REQUEST_HANDLED: "معالجة طلب تواصل", APPOINTMENT_BOOKED: "حجز موعد", APPOINTMENT_CANCELLED: "إلغاء موعد", APPOINTMENT_CHECKED_IN: "تسجيل الحضور", AI_ASSISTANT_QUERY: "سؤال للمساعد", DISCHARGE_SUMMARY_WRITTEN: "تقرير الخروج", ROOM_CREATED: "إنشاء غرفة",
    PATIENT_REGISTERED: 'تسجيل مريض', PATIENT_ADMITTED: 'دخول', PATIENT_DISCHARGED: 'خروج', STAFF_MEMBER_ADDED: 'إضافة موظف', PERMISSIONS_CHANGED: 'تعديل الصلاحيات',
    NFC_CARD_ISSUED: 'إصدار بطاقة NFC', NFC_CARD_REVOKED: 'إلغاء بطاقة NFC', EMERGENCY_ACCESS_GRANTED: 'فتح ولوج الطوارئ', DEPARTMENT_CREATED: 'إحداث مصلحة', BED_STATUS_CHANGED: 'تغيير حالة سرير',
  },
  directory: {
    title: 'المرضى', count: '{n} مريضًا تتابعهم المؤسسة', searchPlaceholder: 'الاسم أو المعرّف الطبي أو الهاتف', admitted: 'المقيمون', outpatient: 'خارجي', allDepartments: 'كل المصالح',
    ageSex: 'السن · الجنس', coverage: 'التغطية', stay: 'الإقامة', lastVisit: 'آخر زيارة', none: 'لا يوجد مريض مطابق', noneHint: 'غيّر عوامل التصفية أو سجّل مريضًا جديدًا.',
    age: { all: 'كل الأعمار', child: 'الأطفال (أقل من 18)', adult: 'البالغون (18–64)', senior: '65 سنة فأكثر' },
    sort: { name: 'ترتيب: الاسم', recent: 'ترتيب: النشاط الأخير', age: 'ترتيب: السن' },
  },
  doctor: {
    agenda: 'برنامج اليوم', openConsultations: '{n} استشارة جارية', resume: 'متابعة', inpatientsSub: 'المرضى المقيمون الذين أنت طبيبهم المسؤول', stable: 'لا تنبيه',
    toValidate: 'نتائج للمصادقة', nothingToValidate: 'لا توجد نتائج في انتظار المصادقة', abnormal: 'غير طبيعية', recentConsultations: 'الاستشارات الأخيرة',
  },
  consult: { subtitle: 'استشاراتك من الأحدث إلى الأقدم', hint: 'يمكن متابعة الاستشارة الجارية من التطبيق المحمول؛ التعديلات متزامنة.' },
  nurse: {
    title: 'لوحة العلاجات', identifyBedside: 'التعريف بجانب سرير المريض', tasks: 'العلاجات المطلوبة', ward: 'مرضى المصلحة', noTasks: 'لا توجد علاجات معلقة حاليًا.',
    task: { DOSE: 'الأدوية', VITALS: 'العلامات الحيوية', LAB_SAMPLE: 'العينات', NURSING_NOTE: 'التسليم' },
    action: { DOSE: 'إعطاء', VITALS: 'تسجيل', LAB_SAMPLE: 'عرض الطلب', NURSING_NOTE: 'كتابة' },
  },
  reception: { title: 'الاستقبال', expected: 'المرضى المنتظرون', waiting: 'في قاعة الانتظار', beds: 'الأسرّة المتاحة حسب المصلحة' },
  overview: { trends: 'تطور العلامات الحيوية', trendsSub: 'آخر 12 قياسًا', normal: 'المعدل', problems: 'التشخيصات النشطة', latestResults: 'آخر النتائج المصادق عليها', history: 'السوابق' },
  history: { CHRONIC: 'الأمراض المزمنة', SURGICAL_HISTORY: 'السوابق الجراحية', FAMILY_HISTORY: 'السوابق العائلية', RISK_FACTOR: 'عوامل الخطر' },
  severity: { LOW: 'ضعيفة', MODERATE: 'متوسطة', HIGH: 'مرتفعة', CRITICAL: 'حرجة' },
  encounterType: { CONSULTATION: 'استشارة', FOLLOW_UP: 'متابعة', EMERGENCY: 'مستعجلات', INPATIENT: 'استشفاء' },
  vitalsShort: { HEART_RATE: 'النبض', SYSTOLIC_BP: 'الانقباضي', DIASTOLIC_BP: 'الانبساطي', TEMPERATURE: 'الحرارة', RESPIRATORY_RATE: 'التنفس', SPO2: 'SpO₂', GLUCOSE: 'السكر', WEIGHT: 'الوزن', PAIN_SCORE: 'الألم' },
  rail: { activeTreatment: 'العلاج الحالي', noTreatment: 'لا يوجد علاج نشط', stay: 'الإقامة', identity: 'التعريف وجهات الاتصال' },
  timeline: { cat: { clinical: 'سريري', medication: 'الأدوية', laboratory: 'المختبر', nursing: 'التمريض', stay: 'الإقامات والإدارة' } },
  services: { title: 'المصالح الاستشفائية', subtitle: 'التنظيم والتأطير والطاقة الاستيعابية', addRoom: 'إضافة غرفة', floor: 'الطابق', noBeds: 'مصلحة بدون أسرّة استشفاء', ext: 'رقم داخلي {n}' },
  reports: { title: 'تقارير النشاط', export: 'تصدير (CSV)', admissions: 'حالات الدخول', discharges: 'حالات الخروج', los: 'متوسط الإقامة (أيام)', noShow: 'الغياب', total: 'المجموع', note: 'معطيات مجمعة حسب المصلحة، بدون معلومات سريرية اسمية.' },
};

export function deepMerge<A extends object, B extends object>(a: A, b: B): A & B {
  const out: Record<string, unknown> = { ...(a as Record<string, unknown>) };
  for (const [k, v] of Object.entries(b)) {
    const cur = out[k];
    out[k] = cur && typeof cur === 'object' && v && typeof v === 'object' ? deepMerge(cur as object, v as object) : v;
  }
  return out as A & B;
}
