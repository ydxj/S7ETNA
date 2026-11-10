import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IdCard, MessageCircle, ShieldCheck } from '@/icons';
import { useI18n } from '@/lib/i18n';
import { theme } from '@/theme';
import { Button, Logo, Txt } from '@/ui';

const c = theme.colors;
import { ONBOARDED_KEY } from '@/lib/onboarding';

/** Three-step introduction shown once to patients after their first sign-in. Stores only a flag. */
export default function Onboarding() {
  const { t, dir } = useI18n();
  const [i, setI] = useState(0);
  const steps = [
    { icon: IdCard, title: t('mx.onb1Title'), body: t('mx.onb1Body') },
    { icon: ShieldCheck, title: t('mx.onb2Title'), body: t('mx.onb2Body') },
    { icon: MessageCircle, title: t('mx.onb3Title'), body: t('mx.onb3Body') },
  ];
  const finish = async () => {
    await SecureStore.setItemAsync(ONBOARDED_KEY, '1').catch(() => undefined);
    router.replace('/(patient)/home');
  };
  const step = steps[i]!;
  const Icon = step.icon;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, direction: dir }}>
      <View style={{ flex: 1, padding: 24, gap: 24 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Logo size={36} />
          <Pressable onPress={finish} hitSlop={10} accessibilityRole="button"><Txt v="small" style={{ color: c.teal[700], fontWeight: '600', fontSize: 14 }}>{t('mx.skip')}</Txt></Pressable>
        </View>
        <View style={{ flex: 1, justifyContent: 'center', gap: 20 }}>
          <View style={{ width: 72, height: 72, borderRadius: 18, backgroundColor: c.teal[50], alignItems: 'center', justifyContent: 'center' }}><Icon size={34} color={c.teal[700]} strokeWidth={1.6} /></View>
          <Txt v="h1" style={{ fontSize: 28, lineHeight: 34 }}>{step.title}</Txt>
          <Txt style={{ fontSize: 17, lineHeight: 25, color: c.ink[700] }}>{step.body}</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, justifyContent: 'center' }}>
          {steps.map((_, k) => <View key={k} style={{ height: 6, width: k === i ? 22 : 6, borderRadius: 3, backgroundColor: k === i ? c.teal[600] : c.ink[200] }} />)}
        </View>
        <Button title={i < steps.length - 1 ? t('mx.next') : t('mx.start')} onPress={() => (i < steps.length - 1 ? setI(i + 1) : finish())} />
      </View>
    </SafeAreaView>
  );
}
