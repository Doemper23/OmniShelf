import * as WebBrowser from 'expo-web-browser';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Card, ListRow, Muted } from '@/components/ui';
import { t } from '@/i18n';
import { discardPending } from '@/lib/analytics';
import { hasBackend } from '@/lib/backend';
import { confirmAction } from '@/lib/confirm';
import { PRIVACY_POLICY_URL } from '@/lib/legal';
import { useAuth } from '@/store/auth';
import { useSettings } from '@/store/settings';
import { useShelf } from '@/store/shelf';
import { space, type, useTheme } from '@/theme';


export default function PrivacyScreen() {
  const p = useTheme();
  const consent = useSettings((s) => s.analyticsConsent);
  const setConsent = useSettings((s) => s.setAnalyticsConsent);
  const user = useAuth((s) => s.user);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <ScrollView contentContainerStyle={{ padding: space(4), gap: space(4), paddingBottom: space(12) }}>
      <Card style={{ gap: space(2) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          <Text style={{ ...type.body, fontWeight: '600', color: p.text, flex: 1 }}>{t('privacy.analytics')}</Text>
          <Switch
            value={consent}
            onValueChange={(v) => {
              setConsent(v);
              if (!v) discardPending();
            }}
            trackColor={{ true: p.accent, false: p.border }}
          />
        </View>
        <Muted style={{ fontSize: 13 }}>{t('privacy.analyticsHelp')}</Muted>
      </Card>

      <Card style={{ paddingVertical: space(1) }}>
        <ListRow icon="document-text-outline" label={t('privacy.policy')} onPress={() => void WebBrowser.openBrowserAsync(PRIVACY_POLICY_URL)} />
        <ListRow icon="download-outline" label={t('privacy.exportData')} onPress={() => router.push('/import-export')} />
        <ListRow
          icon="phone-portrait-outline"
          label={t('privacy.clearLocal')}
          danger
          onPress={() => confirmAction(t('privacy.clearLocalConfirm'), () => useShelf.getState().clearAll())}
        />
      </Card>

      {hasBackend && user ? (
        <Card style={{ gap: space(2) }}>
          <ListRow
            icon="trash-outline"
            label={t('privacy.deleteAccount')}
            danger
            onPress={() =>
              confirmAction(t('privacy.deleteConfirm'), () => {
                useAuth
                  .getState()
                  .deleteAccount()
                  .then(() => setMessage(t('privacy.deleted')))
                  .catch((e: Error) => setMessage(e.message));
              })
            }
          />
          <Muted style={{ fontSize: 13 }}>{t('privacy.deleteAccountHelp')}</Muted>
        </Card>
      ) : null}
      {message ? <Text style={{ ...type.label, color: p.textMuted }}>{message}</Text> : null}
    </ScrollView>
  );
}
