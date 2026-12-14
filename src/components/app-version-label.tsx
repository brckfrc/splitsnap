import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { StyleSheet, Text } from 'react-native';

import { useTheme } from '@/hooks/use-theme';
import { formatAppVersionLabel } from '@/utils/app-version';

type AppVersionLabelProps = {
  /** Small and faint for the login screen; standard muted caption for Settings. */
  faint?: boolean;
};

/**
 * Displays the installed app version, native build number, and active OTA
 * update prefix (omitted for the embedded bundle).
 *
 * The `testID` switches to `app-version-update-ready` once `expo-updates`
 * finishes downloading a background update, so Maestro can wait for the
 * download to complete without a fixed sleep while keeping the UI silent.
 */
export function AppVersionLabel({ faint = false }: AppVersionLabelProps) {
  const t = useTheme();
  const { currentlyRunning, isUpdatePending } = Updates.useUpdates();

  const label = formatAppVersionLabel({
    version: Constants.expoConfig?.version,
    buildNumber: Constants.platform?.ios?.buildNumber,
    updateId: currentlyRunning.updateId,
    isEmbeddedLaunch: currentlyRunning.isEmbeddedLaunch,
  });

  return (
    <Text
      testID={isUpdatePending ? 'app-version-update-ready' : 'app-version-label'}
      style={[
        styles.label,
        { color: t.mutedForeground },
        faint && styles.faint,
      ]}
    >
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: 12,
    textAlign: 'center',
  },
  faint: {
    fontSize: 11,
    opacity: 0.65,
  },
});
