import type { AiAnswer } from '@s7etna/shared-types';
import { useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, BookOpenText, CalendarClock, FileText, MessageCircle, Pill, Plus, Send, ThumbsDown, ThumbsUp } from 'lucide-react-native';
import { api, errorMessage } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useOnline } from '@/lib/realtime';
import { theme } from '@/theme';
import { Badge, OfflineBanner, Row, Txt } from '@/ui';

const c = theme.colors;
interface Msg { id: string; role: 'user' | 'assistant'; content: string; safety?: AiAnswer['safety']; simulated?: boolean; sources?: AiAnswer['sources']; error?: boolean }
type Topic = 'terms' | 'documents' | 'treatment' | 'prepare' | 'orientation';

export default function Assistant() {
  const { t, locale, dir, rtl } = useI18n();
  const online = useOnline();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [topic, setTopic] = useState<Topic>('terms');
  const [rated, setRated] = useState<Record<string, boolean>>({});
  const conv = useRef<string | undefined>(undefined);
  const scroll = useRef<ScrollView>(null);

  const TOPICS: { key: Topic; icon: typeof Pill; label: string; prompts: string[] }[] = [
    { key: 'terms', icon: BookOpenText, label: t('mx.aiTerms'), prompts: [t('mx.aiTerms1'), t('mx.aiTerms2')] },
    { key: 'documents', icon: FileText, label: t('mx.aiDocs'), prompts: [t('mx.aiDocs1'), t('mx.aiDocs2')] },
    { key: 'treatment', icon: Pill, label: t('mx.aiTreatment'), prompts: [t('ai.s1'), t('mx.aiTreatment2')] },
    { key: 'prepare', icon: CalendarClock, label: t('mx.aiPrepare'), prompts: [t('mx.aiPrepare1'), t('mx.aiPrepare2')] },
    { key: 'orientation', icon: AlertTriangle, label: t('mx.aiOrientation'), prompts: [t('mx.aiOrientation1'), t('mx.aiOrientation2')] },
  ];

  const send = async (message: string) => {
    const m = message.trim();
    if (!m || busy) return;
    setMsgs((x) => [...x, { id: `u${Date.now()}`, role: 'user', content: m }]);
    setText('');
    setBusy(true);
    setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 30);
    try {
      const r = await api().post<AiAnswer>('/ai/messages', { conversationId: conv.current, message: m, locale });
      conv.current = r.conversationId;
      setMsgs((x) => [...x, { id: r.messageId, role: 'assistant', content: r.content, safety: r.safety, simulated: r.simulated, sources: r.sources }]);
    } catch (e) {
      setMsgs((x) => [...x, { id: `e${Date.now()}`, role: 'assistant', content: errorMessage(e), error: true }]);
    } finally {
      setBusy(false);
      setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 50);
    }
  };
  const feedback = async (id: string, helpful: boolean) => {
    setRated((r) => ({ ...r, [id]: helpful }));
    await api().post(`/ai/messages/${id}/feedback`, { helpful }).catch(() => setRated((r) => { const n = { ...r }; delete n[id]; return n; }));
  };
  const reset = () => { conv.current = undefined; setMsgs([]); setRated({}); };
  const current = TOPICS.find((x) => x.key === topic)!;

  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: c.bg, direction: dir }}>
      <OfflineBanner />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 10, gap: 6, borderBottomWidth: 1, borderBottomColor: c.border }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Row style={{ gap: 8 }}><MessageCircle size={22} color={c.teal[700]} strokeWidth={1.8} /><Txt v="h1">{t('ai.title')}</Txt></Row>
            {!!msgs.length && (
              <Pressable onPress={reset} accessibilityRole="button" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Plus size={16} color={c.teal[700]} /><Txt v="small" style={{ color: c.teal[700], fontWeight: '600' }}>{t('mx.newConversation')}</Txt>
              </Pressable>
            )}
          </Row>
          <Txt v="small">{t('ai.disclaimer')}</Txt>
        </View>
        <ScrollView ref={scroll} contentContainerStyle={{ padding: 16, gap: 10 }} keyboardShouldPersistTaps="handled">
          {!msgs.length && (
            <View style={{ gap: 12 }}>
              <Txt v="label">{t('mx.aiHelpWith')}</Txt>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                {TOPICS.map((tp) => {
                  const on = tp.key === topic;
                  const I = tp.icon;
                  return (
                    <Pressable key={tp.key} onPress={() => setTopic(tp.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, borderRadius: 19, borderWidth: 1, borderColor: on ? c.teal[600] : c.ink[200], backgroundColor: on ? c.teal[600] : c.surface }}>
                      <I size={15} color={on ? '#fff' : c.ink[700]} strokeWidth={1.8} /><Txt v="small" style={{ color: on ? '#fff' : c.ink[700], fontWeight: '600', fontSize: 13 }}>{tp.label}</Txt>
                    </Pressable>
                  );
                })}
              </ScrollView>
              {current.prompts.map((p) => (
                <Pressable key={p} onPress={() => send(p)} accessibilityRole="button" style={({ pressed }) => ({ borderWidth: 1, borderColor: c.ink[200], backgroundColor: c.surface, borderRadius: 10, padding: 14, opacity: pressed ? 0.75 : 1 })}>
                  <Txt>{p}</Txt>
                </Pressable>
              ))}
              <View style={{ backgroundColor: c.ink[100], borderRadius: 10, padding: 12, gap: 4 }}>
                <Txt v="small" style={{ fontWeight: '700', color: c.ink[700] }}>{t('mx.aiLimitsTitle')}</Txt>
                <Txt v="small">{t('mx.aiLimits')}</Txt>
              </View>
            </View>
          )}
          {msgs.map((m) => {
            const urgent = m.safety?.category === 'URGENT';
            const mine = m.role === 'user';
            return (
              <View key={m.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '88%', backgroundColor: mine ? c.teal[700] : urgent ? c.critical[50] : m.error ? c.warning[50] : c.surface, borderRadius: 12, padding: 12, borderWidth: mine ? 0 : 1, borderColor: urgent ? c.critical[500] : c.border, gap: 8 }}>
                {urgent && <Row style={{ gap: 6 }}><AlertTriangle size={16} color={c.critical[700]} /><Txt v="h3" style={{ color: c.critical[700], fontSize: 14 }}>{t('ai.urgent')}</Txt></Row>}
                <Txt style={{ color: mine ? '#fff' : c.text }}>{m.content}</Txt>
                {!mine && m.simulated && <Badge tone="warn" label={t('ai.simulatedBadge')} />}
                {!!m.sources?.length && (
                  <View style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 6, gap: 2 }}>
                    <Txt v="small" style={{ fontWeight: '700' }}>{t('mx.aiSources')}</Txt>
                    {m.sources.map((s, i) => <Txt key={i} v="small">{s.label}</Txt>)}
                  </View>
                )}
                {!mine && m.safety && (
                  <Row style={{ gap: 16 }}>
                    <Pressable onPress={() => feedback(m.id, true)} disabled={m.id in rated} accessibilityLabel={t('ai.helpful')} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: m.id in rated && !rated[m.id] ? 0.35 : 1 }}>
                      <ThumbsUp size={15} color={rated[m.id] === true ? c.teal[700] : c.ink[500]} /><Txt v="small">{t('ai.helpful')}</Txt>
                    </Pressable>
                    <Pressable onPress={() => feedback(m.id, false)} disabled={m.id in rated} accessibilityLabel={t('ai.notHelpful')} hitSlop={6} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, opacity: m.id in rated && rated[m.id] ? 0.35 : 1 }}>
                      <ThumbsDown size={15} color={rated[m.id] === false ? c.critical[700] : c.ink[500]} /><Txt v="small">{t('ai.notHelpful')}</Txt>
                    </Pressable>
                    {m.id in rated && <Txt v="small" style={{ color: c.success[700] }}>{t('mx.thanksFeedback')}</Txt>}
                  </Row>
                )}
              </View>
            );
          })}
          {busy && <Row style={{ gap: 8 }}><ActivityIndicator color={c.teal[600]} size="small" /><Txt v="small">{t('mx.aiThinking')}</Txt></Row>}
        </ScrollView>
        <View style={{ flexDirection: 'row', gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.surface, alignItems: 'flex-end' }}>
          <TextInput value={text} onChangeText={setText} placeholder={t('ai.placeholder')} placeholderTextColor={c.ink[400]} editable={online} multiline maxLength={1000}
            style={{ flex: 1, minHeight: 44, maxHeight: 120, borderWidth: 1, borderColor: c.ink[200], borderRadius: 22, paddingHorizontal: 14, paddingTop: 11, fontSize: 16, textAlign: rtl ? 'right' : 'left', color: c.text }} />
          <Pressable onPress={() => send(text)} disabled={!text.trim() || !online || busy} accessibilityRole="button" accessibilityLabel={t('mx.send')}
            style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: !text.trim() || !online || busy ? c.ink[200] : c.teal[700], alignItems: 'center', justifyContent: 'center' }}>
            <Send size={18} color="#fff" style={rtl ? { transform: [{ scaleX: -1 }] } : undefined} />
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
