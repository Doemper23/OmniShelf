import { Alert, Platform } from 'react-native';
import { t } from '@/i18n';

/** Cross-platform destructive confirmation (window.confirm on web, Alert on native). */
export function confirmAction(message: string, onYes: () => void, yesLabel = t('common.delete')) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert(message, undefined, [
    { text: t('common.cancel'), style: 'cancel' },
    { text: yesLabel, style: 'destructive', onPress: onYes },
  ]);
}
