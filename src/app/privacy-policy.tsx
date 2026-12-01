import { ScrollView, Text, View } from 'react-native';
import { Muted } from '@/components/ui';
import { PRIVACY_POLICY } from '@/content/privacyPolicy';
import { t } from '@/i18n';
import { CONTACT_EMAIL, OPERATOR_NAME, policyReady, POLICY_UPDATED } from '@/lib/legal';
import { space, type, useTheme } from '@/theme';

const fill = (s: string) => s.replace(/\{operator\}/g, OPERATOR_NAME).replace(/\{email\}/g, CONTACT_EMAIL);

/** Public page (no sign-in): the address given to the app stores and linked from the app. */
export default function PrivacyPolicyScreen() {
  const p = useTheme();
  if (!policyReady) {
    return (
      <ScrollView contentContainerStyle={{ padding: space(5) }}>
        <Muted>{t('privacy.policyPending')}</Muted>
      </ScrollView>
    );
  }
  return (
    <ScrollView contentContainerStyle={{ padding: space(5), paddingBottom: space(16), alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 680, gap: space(5) }}>
        <View style={{ gap: space(1) }}>
          <Text accessibilityRole="header" style={{ ...type.display, fontSize: 30, color: p.text }}>
            {t('privacy.policyTitle')}
          </Text>
          <Text style={{ ...type.caption, color: p.textFaint }}>{t('privacy.policyUpdated', { date: POLICY_UPDATED })}</Text>
        </View>
        {PRIVACY_POLICY.map((s) => (
          <View key={s.heading} style={{ gap: space(2) }}>
            <Text accessibilityRole="header" style={{ ...type.heading, fontSize: 19, color: p.text }}>
              {s.heading}
            </Text>
            {s.paragraphs?.map((x) => (
              <Text key={x} style={{ ...type.body, color: p.textMuted, lineHeight: 23 }}>
                {fill(x)}
              </Text>
            ))}
            {s.bullets?.map((x) => (
              <View key={x} style={{ flexDirection: 'row', gap: space(2.5) }}>
                <Text style={{ ...type.body, color: p.textFaint }}>•</Text>
                <Text style={{ ...type.body, color: p.textMuted, lineHeight: 23, flex: 1 }}>{fill(x)}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
