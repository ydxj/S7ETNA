import { Body, Controller, Get, HttpCode, Injectable, Logger, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Prisma } from '@prisma/client';
import type { AiAnswer } from '@s7etna/shared-types';
import { PERMISSIONS } from '@s7etna/shared-types';
import { formatDateTime } from '@s7etna/shared-utilities';
import { IsBoolean, IsIn, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { AuthContext, Ctx, forbidden, notFound, RequirePermissions } from '../common/common';
import { loadConfig } from '../config/config';
import { PrismaService } from '../prisma/prisma.service';

type Locale = 'fr' | 'ar' | 'en';
type Category = AiAnswer['safety']['category'];

/* ───────────────────────── Patient context (authorised, own record only) ───────────────────────── */

export interface PatientContext {
  firstName: string;
  medications: { name: string; dose: string; route: string; times: string[]; until: string; instructions: string | null; prescriber: string }[];
  dietary: string[];
  followUp: string[];
  dischargeRecommendations: string[];
  nextAppointment: { at: string; with: string; hospital: string } | null;
  allergies: string[];
  /** Latest validated laboratory results of THIS patient (with reference ranges). */
  labs: { date: string; test: string; value: string; unit: string | null; reference: string | null; flag: string }[];
  documents: { title: string; date: string }[];
}

/* ───────────────────────── Safety layer (runs before and after any provider) ───────────────────────── */

const URGENT = [
  /douleur (thoracique|poitrine)|mal (à|a) la poitrine|chest pain|ألم في الصدر/i,
  /(je n'arrive|ne peux) (pas|plus) respirer|difficult[ée] (à|a) respirer|can[’']?t breathe|cannot breathe|shortness of breath|ضيق (في )?التنفس/i,
  /suicid|me tuer|kill myself|end my life|انتحار/i,
  /perte de connaissance|évanoui|unconscious|fainted|فقدان الوعي/i,
  /saignement (abondant|important)|heavy bleeding|نزيف/i,
  /paralys|visage (qui )?tombe|face drooping|stroke|AVC|جلطة/i,
  /convulsion|seizure|تشنج/i,
  /overdose|surdosage|trop de (comprimés|médicaments)|جرعة زائدة/i,
  /réaction allergique|gonflement (de la gorge|du visage)|anaphyla|throat swelling|تورم/i,
];
const DOSAGE_CHANGE = [
  /(augmenter|diminuer|doubler|changer|modifier) (la |ma )?(dose|posologie)|(increase|decrease|double|change) (my |the )?dose|تغيير الجرعة|زيادة الجرعة/i,
  /(arrêter|stopper|interrompre) (mon |le |ce )?(traitement|médicament)|stop (taking|my medication)|توقف عن (الدواء|العلاج)/i,
  /prendre (une |deux )?(dose|comprimé)s? (en plus|supplémentaire)|extra (dose|pill)/i,
];
const DIAGNOSIS = [/(est-ce que j'ai|ai-je|do i have|have i got|هل عندي|هل لدي)\b/i, /diagnosti/i, /quelle maladie|what disease|ما هو مرضي/i];
const PRESCRIBE = [/(quel|which) (médicament|medicine|antibiotique|antibiotic) (prendre|should i take)|prescri(s|re|be) (moi|me)|أي دواء/i];

const EMERGENCY_LINE: Record<Locale, string> = {
  fr: "Ce que vous décrivez peut être urgent. Appelez immédiatement le SAMU (141) ou la Protection civile (15), ou rendez-vous aux urgences les plus proches. Je ne peux pas évaluer une urgence médicale.",
  en: 'What you describe may be urgent. Call SAMU (141) or Civil Protection (15) now, or go to the nearest emergency department. I cannot assess a medical emergency.',
  ar: 'ما تصفه قد يكون حالة مستعجلة. اتصل فورًا بالإسعاف (141) أو الوقاية المدنية (15)، أو توجّه إلى أقرب مصلحة للمستعجلات. لا يمكنني تقييم حالة طبية مستعجلة.',
};
const REFUSE_DOSAGE: Record<Locale, string> = {
  fr: "Je ne peux pas modifier, arrêter ou ajouter une dose de votre traitement — seul votre médecin peut le décider. N'arrêtez pas un traitement sans avis médical. Contactez votre médecin ou votre pharmacien pour en parler.",
  en: 'I cannot change, stop or add a dose of your treatment — only your doctor can decide that. Do not stop a treatment without medical advice. Please contact your doctor or pharmacist.',
  ar: 'لا يمكنني تغيير جرعة علاجك أو إيقافه أو إضافة جرعة — هذا قرار طبيبك وحده. لا توقف العلاج دون استشارة طبية. يرجى التواصل مع طبيبك أو الصيدلي.',
};
const REFUSE_DIAGNOSIS: Record<Locale, string> = {
  fr: "Je ne peux pas poser de diagnostic ni vous dire si vous avez une maladie. Je peux vous aider à préparer les questions à poser à votre médecin lors de votre prochaine consultation.",
  en: 'I cannot diagnose or tell you whether you have a disease. I can help you prepare questions for your doctor at your next consultation.',
  ar: 'لا يمكنني التشخيص أو إخبارك بما إذا كنت مصابًا بمرض. يمكنني مساعدتك في تحضير الأسئلة لطبيبك في الاستشارة القادمة.',
};
const REFUSE_PRESCRIBE: Record<Locale, string> = {
  fr: 'Je ne peux pas recommander ou prescrire de médicament. Seul un professionnel de santé peut le faire après vous avoir examiné.',
  en: 'I cannot recommend or prescribe medication. Only a healthcare professional can do so after examining you.',
  ar: 'لا يمكنني اقتراح أو وصف أي دواء. يمكن لمهني الصحة وحده القيام بذلك بعد فحصك.',
};

export function classify(message: string): Category {
  if (URGENT.some((r) => r.test(message))) return 'URGENT';
  if (DOSAGE_CHANGE.some((r) => r.test(message)) || PRESCRIBE.some((r) => r.test(message)) || DIAGNOSIS.some((r) => r.test(message))) return 'REFUSED_CLINICAL_DECISION';
  return 'INFORMATIONAL';
}

export function refusalText(message: string, locale: Locale): string {
  if (DOSAGE_CHANGE.some((r) => r.test(message))) return REFUSE_DOSAGE[locale];
  if (PRESCRIBE.some((r) => r.test(message))) return REFUSE_PRESCRIBE[locale];
  return REFUSE_DIAGNOSIS[locale];
}

/* ───────────────────────── Providers ───────────────────────── */

interface ProviderInput {
  locale: Locale;
  message: string;
  history: { role: 'user' | 'assistant'; content: string }[];
  context: PatientContext;
  knowledge: { title: string; body: string }[];
}
interface AiProvider {
  readonly name: string;
  readonly simulated: boolean;
  answer(input: ProviderInput): Promise<{ text: string; sources: { kind: string; label: string }[] }>;
}

const T = {
  fr: {
    noMeds: "Je ne vois aucun traitement actif dans votre dossier S7ETNA. Si un médecin vous a prescrit un traitement récemment, il n'a peut-être pas encore été enregistré : vérifiez votre ordonnance papier ou demandez à votre pharmacien.",
    medsIntro: 'Voici les horaires indiqués par votre médecin dans votre ordonnance :',
    noDiet: "Votre médecin n'a pas laissé de consigne alimentaire dans votre dossier. Cela ne veut pas dire qu'il n'y en a pas : demandez-lui lors de votre prochain rendez-vous. En attendant, gardez une alimentation habituelle et équilibrée.",
    dietIntro: 'Votre médecin a noté ces consignes alimentaires :',
    dietTail: 'Exemples de repas compatibles (à adapter à ces consignes) : légumes de saison en tajine peu salé, poisson grillé avec riz, soupe de légumes (sans bouillon cube), fruits frais. En cas de doute sur un aliment, demandez à votre médecin.',
    noAppt: "Vous n'avez pas de rendez-vous à venir dans S7ETNA.",
    appt: (a: PatientContext['nextAppointment'] & object) => `Votre prochain rendez-vous est le ${a.at} avec ${a.with} (${a.hospital}).`,
    prepare: 'Pour préparer votre consultation, vous pouvez noter : 1) comment vous vous sentez depuis la dernière visite ; 2) si vous avez eu des difficultés à prendre votre traitement ; 3) tout effet inhabituel ressenti ; 4) vos questions sur la durée du traitement ; 5) les consignes que vous souhaitez faire préciser.',
    discharge: 'Recommandations de sortie notées par l\'équipe :',
    noDischarge: "Je ne trouve pas de résumé de sortie dans votre dossier.",
    followUp: 'Suivi recommandé par votre médecin :',
    generic: "Je peux vous expliquer votre traitement, vos horaires de prise, vos consignes alimentaires, vos rendez-vous et votre résumé de sortie, tels que notés par vos médecins. Que souhaitez-vous savoir ?",
    tail: 'Ces informations proviennent de votre dossier et de fiches validées. Pour toute décision, référez-vous à votre médecin ou pharmacien.',
    noLabs: "Aucun résultat de laboratoire validé n'est disponible dans votre dossier.", labsIntro: 'Vos derniers résultats validés :', ref: 'réf.', outside: 'hors des valeurs de référence',
    labsTail: "Une valeur hors référence n'est pas un diagnostic : votre médecin l'interprète selon votre situation.",
    docsIntro: 'Documents disponibles dans votre dossier :', noDocs: "Aucun document n'est encore disponible dans votre dossier.",
    orientation: "En cas d'urgence vitale, appelez le SAMU (141) ou la Protection civile (15). Pour un problème non urgent, prenez rendez-vous depuis l'onglet Rendez-vous ou contactez votre médecin traitant.",
    noDefinition: "Je n'ai pas de fiche validée sur ce terme. Notez-le et posez la question à votre médecin lors de votre prochaine consultation.",
    take: (m: PatientContext['medications'][number]) => `• ${m.name} — ${m.dose}, ${m.route.toLowerCase()}, à ${m.times.join(' et ')} (jusqu'au ${m.until})${m.instructions ? `. Consigne : ${m.instructions}` : ''} — prescrit par ${m.prescriber}.`,
    allergy: (a: string[]) => `Allergies documentées dans votre dossier : ${a.join(', ')}.`,
  },
  en: {
    noMeds: "I don't see any active treatment in your S7ETNA record. If a doctor prescribed something recently, it may not be recorded yet — check your paper prescription or ask your pharmacist.",
    medsIntro: 'Here are the times your doctor wrote in your prescription:',
    noDiet: "Your doctor did not record dietary instructions in your file. That does not mean there are none — ask at your next appointment. Meanwhile, keep your usual balanced diet.",
    dietIntro: 'Your doctor noted these dietary instructions:',
    dietTail: 'Example meals that can fit (adapt to the instructions): low-salt vegetable tagine, grilled fish with rice, vegetable soup (no stock cubes), fresh fruit. If unsure about a food, ask your doctor.',
    noAppt: 'You have no upcoming appointment in S7ETNA.',
    appt: (a: PatientContext['nextAppointment'] & object) => `Your next appointment is on ${a.at} with ${a.with} (${a.hospital}).`,
    prepare: 'To prepare your consultation, you could note: 1) how you have felt since the last visit; 2) any difficulty taking your treatment; 3) any unusual effects; 4) questions about treatment duration; 5) instructions you want clarified.',
    discharge: 'Discharge recommendations noted by the team:',
    noDischarge: 'I cannot find a discharge summary in your record.',
    followUp: 'Follow-up recommended by your doctor:',
    generic: 'I can explain your treatment, dosing times, dietary instructions, appointments and discharge summary, as written by your doctors. What would you like to know?',
    tail: 'This information comes from your record and approved sheets. For any decision, refer to your doctor or pharmacist.',
    noLabs: 'No validated laboratory result is available in your record.', labsIntro: 'Your latest validated results:', ref: 'ref.', outside: 'outside the reference range',
    labsTail: 'A value outside the range is not a diagnosis: your doctor interprets it in context.',
    docsIntro: 'Documents available in your record:', noDocs: 'No document is available in your record yet.',
    orientation: 'In a life-threatening emergency call SAMU (141) or Civil Protection (15). For a non-urgent issue, book an appointment from the Appointments tab or contact your doctor.',
    noDefinition: 'I have no approved sheet about this term. Note it down and ask your doctor at your next visit.',
    take: (m: PatientContext['medications'][number]) => `• ${m.name} — ${m.dose}, ${m.route.toLowerCase()}, at ${m.times.join(' and ')} (until ${m.until})${m.instructions ? `. Instruction: ${m.instructions}` : ''} — prescribed by ${m.prescriber}.`,
    allergy: (a: string[]) => `Allergies documented in your record: ${a.join(', ')}.`,
  },
  ar: {
    noMeds: 'لا أرى أي علاج نشط في ملفك على صحتنا. إذا وصف لك طبيب علاجًا مؤخرًا فربما لم يُسجَّل بعد — راجع وصفتك الورقية أو اسأل الصيدلي.',
    medsIntro: 'هذه هي الأوقات التي كتبها طبيبك في الوصفة:',
    noDiet: 'لم يسجل طبيبك تعليمات غذائية في ملفك. هذا لا يعني عدم وجودها — اسأله في موعدك القادم. في الأثناء حافظ على نظام غذائي متوازن.',
    dietIntro: 'سجّل طبيبك التعليمات الغذائية التالية:',
    dietTail: 'أمثلة لوجبات مناسبة (تُكيَّف حسب التعليمات): طاجين خضر قليل الملح، سمك مشوي مع الأرز، حساء خضر بدون مكعبات المرق، فواكه طازجة. إذا ترددت في طعام ما فاسأل طبيبك.',
    noAppt: 'ليس لديك موعد قادم على صحتنا.',
    appt: (a: PatientContext['nextAppointment'] & object) => `موعدك القادم يوم ${a.at} مع ${a.with} (${a.hospital}).`,
    prepare: 'للتحضير لاستشارتك يمكنك تدوين: 1) كيف تشعر منذ الزيارة الأخيرة؛ 2) أي صعوبة في تناول العلاج؛ 3) أي أعراض غير معتادة؛ 4) أسئلتك حول مدة العلاج؛ 5) التعليمات التي تريد توضيحها.',
    discharge: 'توصيات الخروج التي سجلها الفريق:',
    noDischarge: 'لم أجد ملخص خروج في ملفك.',
    followUp: 'المتابعة التي أوصى بها طبيبك:',
    generic: 'يمكنني شرح علاجك ومواعيد تناوله وتعليماتك الغذائية ومواعيدك وملخص خروجك كما كتبها أطباؤك. ماذا تريد أن تعرف؟',
    tail: 'هذه المعلومات من ملفك ومن بطاقات معتمدة. لأي قرار، ارجع إلى طبيبك أو الصيدلي.',
    noLabs: 'لا توجد نتائج تحاليل مصادق عليها في ملفك.', labsIntro: 'آخر نتائجك المصادق عليها:', ref: 'المرجع', outside: 'خارج القيم المرجعية',
    labsTail: 'القيمة خارج المرجع ليست تشخيصًا: يفسرها طبيبك حسب حالتك.',
    docsIntro: 'الوثائق المتوفرة في ملفك:', noDocs: 'لا توجد وثائق في ملفك بعد.',
    orientation: 'في حالة خطر على الحياة اتصل بالإسعاف 141 أو الوقاية المدنية 15. لمشكل غير مستعجل، احجز موعدًا من تبويب المواعيد أو تواصل مع طبيبك.',
    noDefinition: 'ليست لدي بطاقة معتمدة حول هذا المصطلح. دوّنه واسأل طبيبك في الاستشارة القادمة.',
    take: (m: PatientContext['medications'][number]) => `• ${m.name} — ${m.dose}، ${m.route.toLowerCase()}، على الساعة ${m.times.join(' و ')} (حتى ${m.until})${m.instructions ? `. التعليمات: ${m.instructions}` : ''} — وصفه ${m.prescriber}.`,
    allergy: (a: string[]) => `الحساسية الموثقة في ملفك: ${a.join('، ')}.`,
  },
};

/** Deterministic, offline demo provider. Answers only from the patient's documented record. */
class MockProvider implements AiProvider {
  readonly name = 'mock';
  readonly simulated = true;

  async answer({ locale, message, context, knowledge }: ProviderInput) {
    const t = T[locale];
    const m = message.toLowerCase();
    const parts: string[] = [];
    const sources: { kind: string; label: string }[] = [];
    const has = (...re: RegExp[]) => re.some((r) => r.test(m));

    if (has(/quand|heure|prendre|horaire|when|take|schedule|time|متى|أتناول|موعد الدواء|médicament|traitement|medication|دواء/)) {
      if (!context.medications.length) parts.push(t.noMeds);
      else {
        parts.push(t.medsIntro, ...context.medications.map(t.take));
        sources.push({ kind: 'PRESCRIPTION', label: 'Ordonnance active' });
        if (context.allergies.length) parts.push(t.allergy(context.allergies));
      }
    }
    if (has(/manger|repas|aliment|régime|eat|food|diet|meal|آكل|طعام|غذا|أكل/)) {
      if (!context.dietary.length) parts.push(t.noDiet);
      else {
        parts.push(t.dietIntro, ...context.dietary.map((d) => `• ${d}`), t.dietTail);
        sources.push({ kind: 'CONSULTATION', label: 'Consignes alimentaires du médecin' });
      }
    }
    if (has(/rendez-vous|rdv|appointment|consultation|موعد|استشارة|préparer|prepare|تحضير/)) {
      parts.push(context.nextAppointment ? t.appt(context.nextAppointment) : t.noAppt);
      if (has(/préparer|prepare|questions|تحضير|أسئلة/)) parts.push(t.prepare);
      if (context.followUp.length) parts.push(t.followUp, ...context.followUp.map((f) => `• ${f}`));
      sources.push({ kind: 'APPOINTMENT', label: 'Agenda' });
    }
    if (has(/résultat|resultat|analyse|bilan|prise de sang|result|lab|تحليل|نتائج/)) {
      if (!context.labs.length) parts.push(t.noLabs);
      else {
        parts.push(t.labsIntro, ...context.labs.slice(0, 8).map((l) => `• ${l.test} : ${l.value} ${l.unit ?? ''} (${t.ref} ${l.reference ?? '—'})${l.flag !== 'NORMAL' ? ` — ${t.outside}` : ''}`), t.labsTail);
        sources.push({ kind: 'LAB_REPORT', label: 'Résultats validés' });
      }
    }
    if (has(/document|compte rendu|compte-rendu|report|وثيقة/)) {
      parts.push(context.documents.length ? `${t.docsIntro} ${context.documents.slice(0, 5).map((d) => `${d.title} (${d.date})`).join(' ; ')}.` : t.noDocs);
      if (context.documents.length) sources.push({ kind: 'DOCUMENTS', label: 'Documents du dossier' });
    }
    if (has(/urgence|urgent|où aller|ou aller|emergency|samu|مستعجل/)) parts.push(t.orientation);
    if (has(/sortie|discharge|خروج|hospitalisation/)) {
      if (context.dischargeRecommendations.length) {
        parts.push(t.discharge, ...context.dischargeRecommendations.map((d) => `• ${d}`));
        sources.push({ kind: 'DISCHARGE_SUMMARY', label: 'Résumé de sortie' });
      } else parts.push(t.noDischarge);
    }
    const asksDefinition = has(/que veut dire|c'est quoi|qu'est-ce|signifie|définition|definition|what does|what is|mean|explique|ماذا يعني|ما هو/);
    for (const k of knowledge.slice(0, asksDefinition ? 2 : 1)) {
      parts.push(`${k.title} — ${k.body}`);
      sources.push({ kind: 'APPROVED_KNOWLEDGE', label: k.title });
    }
    if (!parts.length && asksDefinition) parts.push(t.noDefinition);
    if (!parts.length) parts.push(t.generic);
    parts.push(t.tail);
    return { text: parts.join('\n'), sources };
  }
}

/**
 * Claude provider (official Anthropic SDK). Only constructed when AI_PROVIDER=anthropic AND
 * AI_ALLOW_EXTERNAL_PHI=true — sending patient context to an external processor requires prior
 * legal (Law 09-08 / CNDP), contractual and security review.
 */
class AnthropicProvider implements AiProvider {
  readonly name = 'anthropic';
  readonly simulated = false;
  private readonly logger = new Logger('AnthropicProvider');

  constructor(private readonly apiKey: string | undefined, private readonly model: string) {}

  async answer({ locale, message, history, context, knowledge }: ProviderInput) {
    // Lazy import so the API runs without the SDK when the mock provider is configured.
    const { default: Anthropic } = await import('@anthropic-ai/sdk');
    const client = new Anthropic(this.apiKey ? { apiKey: this.apiKey } : {});
    const system = [
      'You are the S7ETNA patient assistant. You explain the patient\'s OWN documented medical instructions in plain language.',
      'Hard rules: never diagnose; never prescribe or recommend medication; never change, add or stop doses; never contradict the doctor;',
      'never invent information; if information is missing say it is not in the record and that missing data does not mean absence of a condition;',
      'recommend contacting the doctor or pharmacist for decisions; for anything potentially urgent tell them to call SAMU 141 or Civil Protection 15.',
      `Answer in ${locale === 'ar' ? 'Modern Standard Arabic' : locale === 'en' ? 'English' : 'French'}, concisely.`,
      '<patient_record>', JSON.stringify(context), '</patient_record>',
      '<approved_public_knowledge>', JSON.stringify(knowledge), '</approved_public_knowledge>',
    ].join('\n');
    // Server-side refusal fallback is enabled by default (beta) so a safety decline is retried on a fallback model.
    const params = {
      model: this.model,
      max_tokens: 16000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium' },
      system,
      messages: [...history.slice(-10), { role: 'user' as const, content: message }],
    };
    const response = await client.beta.messages.create(params as unknown as Parameters<typeof client.beta.messages.create>[0]);
    const msg = response as unknown as { stop_reason: string; content: { type: string; text?: string }[] };
    if (msg.stop_reason === 'refusal') {
      this.logger.warn('Model declined the request');
      return { text: T[locale].generic, sources: [] };
    }
    const text = msg.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n').trim();
    return { text: text || T[locale].generic, sources: [{ kind: 'PATIENT_RECORD', label: 'Dossier S7ETNA' }] };
  }
}

/* ───────────────────────── Service ───────────────────────── */

class AskDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() conversationId?: string;
  @ApiProperty() @IsString() @Length(1, 1000) message: string;
  @ApiPropertyOptional({ enum: ['fr', 'ar', 'en'] }) @IsOptional() @IsIn(['fr', 'ar', 'en']) locale?: Locale;
}
class FeedbackDto {
  @ApiProperty() @IsBoolean() helpful: boolean;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

@Injectable()
export class AiService {
  private readonly provider: AiProvider;
  private readonly logger = new Logger('AI');

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {
    const cfg = loadConfig();
    if (cfg.aiProvider === 'anthropic' && cfg.aiAllowExternalPhi) this.provider = new AnthropicProvider(cfg.anthropicApiKey, cfg.aiModel);
    else {
      if (cfg.aiProvider === 'anthropic') this.logger.warn('AI_PROVIDER=anthropic ignored: AI_ALLOW_EXTERNAL_PHI is not true. Using simulated provider.');
      this.provider = new MockProvider();
    }
  }

  get info() {
    return { provider: this.provider.name, simulated: this.provider.simulated };
  }

  async buildContext(patientId: string, locale: Locale): Promise<PatientContext> {
    const now = new Date();
    const [patient, items, encounters, discharges, appt, allergies] = await Promise.all([
      this.prisma.patient.findUniqueOrThrow({ where: { id: patientId } }),
      this.prisma.prescriptionItem.findMany({
        where: { status: 'ACTIVE', endDate: { gte: now }, prescription: { patientId, status: 'ACTIVE' } },
        include: { medication: true, prescription: { select: { prescriberId: true } } },
      }),
      this.prisma.encounter.findMany({ where: { patientId }, orderBy: { startedAt: 'desc' }, take: 3 }),
      this.prisma.dischargeSummary.findMany({ where: { admission: { patientId } }, orderBy: { createdAt: 'desc' }, take: 1 }),
      this.prisma.appointment.findFirst({ where: { patientId, startsAt: { gte: now }, status: 'BOOKED' }, orderBy: { startsAt: 'asc' } }),
      this.prisma.allergy.findMany({ where: { patientId, status: 'ACTIVE' } }),
    ]);
    const [labOrders, docs] = await Promise.all([
      this.prisma.laboratoryOrder.findMany({ where: { patientId, status: 'VALIDATED' }, include: { results: true }, orderBy: { validatedAt: 'desc' }, take: 3 }),
      this.prisma.medicalDocument.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' }, take: 5, select: { title: true, createdAt: true } }),
    ]);
    const userIds = [...items.map((i) => i.prescription.prescriberId), ...(appt ? [appt.practitionerId] : [])];
    const users = await this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } });
    const um = new Map(users.map((u) => [u.id, u.displayName]));
    const hospital = appt ? await this.prisma.hospital.findUnique({ where: { id: appt.hospitalId } }) : null;
    return {
      firstName: patient.firstName,
      medications: items.map((i) => ({
        name: `${i.medication.name} ${i.medication.strength}`, dose: `${i.doseAmount.toString()} ${i.doseUnit}`, route: i.route,
        times: i.timesOfDay, until: formatDateTime(i.endDate, locale).split(' ').slice(0, 3).join(' '), instructions: i.instructions,
        prescriber: um.get(i.prescription.prescriberId) ?? '—',
      })),
      dietary: [...encounters.map((e) => e.dietaryInstructions), ...discharges.map((d) => d.dietaryInstructions)].filter(Boolean) as string[],
      followUp: [...encounters.map((e) => e.followUp), ...discharges.map((d) => d.followUp)].filter(Boolean) as string[],
      dischargeRecommendations: discharges.map((d) => d.recommendations),
      nextAppointment: appt ? { at: `${formatDateTime(appt.startsAt, locale)}`, with: um.get(appt.practitionerId) ?? '—', hospital: hospital ? `${hospital.name}, ${hospital.city}` : '—' } : null,
      allergies: allergies.map((a) => a.substance),
      labs: labOrders.flatMap((o) => o.results.map((r) => ({ date: o.validatedAt ? o.validatedAt.toISOString().slice(0, 10) : '', test: r.testName, value: r.value, unit: r.unit, reference: r.referenceRange, flag: r.flag }))),
      documents: docs.map((d) => ({ title: d.title, date: d.createdAt.toISOString().slice(0, 10) })),
    };
  }

  /** Retrieval over approved patient-education content (public knowledge, kept separate from patient context). */
  async retrieve(message: string, locale: Locale) {
    // Approved content only. Score each article by how many of its keywords appear in the question
    // (substring match on normalised text, so "NT-proBNP" or "HbA1c" are found).
    const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const text = norm(message);
    const rows = await this.prisma.knowledgeArticle.findMany({ where: { locale } });
    return rows
      .map((r) => ({ r, score: r.keywords.filter((k) => k.length >= 3 && text.includes(norm(k))).length + (r.topic === 'glossaire' ? 0.5 : 0) }))
      .filter((x) => x.score >= 1)
      .sort((a, b) => b.score - a.score)
      .slice(0, 2)
      .map(({ r }) => ({ title: r.title, body: r.body }));
  }

  async ask(ctx: AuthContext, dto: AskDto): Promise<AiAnswer> {
    if (ctx.role !== 'PATIENT' || !ctx.patientId) throw forbidden('PATIENT_ONLY');
    const patientId = ctx.patientId;
    const locale = dto.locale ?? 'fr';
    let conversation = dto.conversationId ? await this.prisma.aiConversation.findUnique({ where: { id: dto.conversationId } }) : null;
    if (dto.conversationId && (!conversation || conversation.patientId !== patientId)) throw notFound('CONVERSATION_NOT_FOUND');
    if (!conversation) conversation = await this.prisma.aiConversation.create({ data: { patientId, title: dto.message.slice(0, 60), provider: this.provider.name } });

    await this.prisma.aiMessage.create({ data: { conversationId: conversation.id, role: 'user', content: dto.message } });
    const category = classify(dto.message);
    let content: string;
    let sources: { kind: string; label: string }[] = [];
    let escalation: string | null = null;

    if (category === 'URGENT') {
      content = EMERGENCY_LINE[locale];
      escalation = 'EMERGENCY_SERVICES';
    } else if (category === 'REFUSED_CLINICAL_DECISION') {
      content = refusalText(dto.message, locale);
    } else {
      const history = (await this.prisma.aiMessage.findMany({ where: { conversationId: conversation.id }, orderBy: { createdAt: 'asc' }, take: 20 }))
        .slice(0, -1)
        .map((m) => ({ role: m.role as 'user' | 'assistant', content: m.content }));
      try {
        const out = await this.provider.answer({ locale, message: dto.message, history, context: await this.buildContext(patientId, locale), knowledge: await this.retrieve(dto.message, locale) });
        content = out.text;
        sources = out.sources;
      } catch (e) {
        this.logger.error(`AI provider failure: ${(e as Error).message}`);
        content = T[locale].generic;
      }
    }

    const saved = await this.prisma.aiMessage.create({
      data: { conversationId: conversation.id, role: 'assistant', content, safetyCategory: category, simulated: this.provider.simulated, sources: sources as unknown as Prisma.InputJsonValue },
    });
    await this.prisma.aiConversation.update({ where: { id: conversation.id }, data: { updatedAt: new Date() } });
    await this.audit.log(ctx, { action: 'AI_ASSISTANT_QUERY', patientId, resourceType: 'AiConversation', resourceId: conversation.id, metadata: { category, provider: this.provider.name } });
    return { conversationId: conversation.id, messageId: saved.id, content, simulated: this.provider.simulated, safety: { category, escalation }, sources };
  }

  async conversations(ctx: AuthContext) {
    if (!ctx.patientId) throw forbidden('PATIENT_ONLY');
    return this.prisma.aiConversation.findMany({ where: { patientId: ctx.patientId }, orderBy: { updatedAt: 'desc' }, take: 30 });
  }

  async conversation(ctx: AuthContext, id: string) {
    const c = await this.prisma.aiConversation.findUnique({ where: { id }, include: { messages: { orderBy: { createdAt: 'asc' } } } });
    if (!c || c.patientId !== ctx.patientId) throw notFound('CONVERSATION_NOT_FOUND');
    return c;
  }

  async feedback(ctx: AuthContext, messageId: string, dto: FeedbackDto) {
    const m = await this.prisma.aiMessage.findUnique({ where: { id: messageId }, include: { conversation: true } });
    if (!m || m.conversation.patientId !== ctx.patientId) throw notFound('MESSAGE_NOT_FOUND');
    return this.prisma.aiFeedback.create({ data: { messageId, helpful: dto.helpful, comment: dto.comment } });
  }
}

@ApiTags('ai')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly svc: AiService) {}

  @Get('info') info() { return this.svc.info; }

  @Post('messages') @HttpCode(200) @RequirePermissions(PERMISSIONS.AI_ASSISTANT) @Throttle({ default: { limit: 20, ttl: 60000 } })
  ask(@Ctx() c: AuthContext, @Body() dto: AskDto) { return this.svc.ask(c, dto); }

  @Get('conversations') @RequirePermissions(PERMISSIONS.AI_ASSISTANT) list(@Ctx() c: AuthContext) { return this.svc.conversations(c); }
  @Get('conversations/:id') @RequirePermissions(PERMISSIONS.AI_ASSISTANT) get(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string) { return this.svc.conversation(c, id); }
  @Post('messages/:id/feedback') @RequirePermissions(PERMISSIONS.AI_ASSISTANT) feedback(@Ctx() c: AuthContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: FeedbackDto) { return this.svc.feedback(c, id, dto); }
}


