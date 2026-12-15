import * as AppleAuthentication from 'expo-apple-authentication';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Toast from 'react-native-toast-message';

import { Radii, Spacing } from '@/constants/theme';
import { useColorScheme } from '@/hooks/use-color-scheme';
import { useTheme } from '@/hooks/use-theme';
import { signInWithApple, signInWithGoogle } from '@/services/auth';
import { socialAuthErrorMessage } from '@/utils/social-auth';

export type SocialSignInButtonsProps = {
  mode: 'signin' | 'signup';
  disabled?: boolean;
  onLoadingChange?: (loading: boolean) => void;
  onSuccess?: () => void;
};

function GoogleLogo({ size = 20 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <Path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </Svg>
  );
}

/**
 * Shared Apple + Google sign-in buttons used on Login, Register, and the
 * upcoming Unified Auth screen. Follows Apple HIG order (Apple first) and
 * adapts to the active light/dark theme.
 */
export function SocialSignInButtons({
  mode,
  disabled = false,
  onLoadingChange,
  onSuccess,
}: SocialSignInButtonsProps) {
  const t = useTheme();
  const scheme = useColorScheme();
  const isDark = scheme !== 'unspecified' && scheme !== 'light';

  const [appleAvailable, setAppleAvailable] = useState(Platform.OS === 'ios');
  const [activeProvider, setActiveProvider] = useState<'apple' | 'google' | null>(null);

  useEffect(() => {
    let mounted = true;
    AppleAuthentication.isAvailableAsync()
      .then((available) => {
        if (mounted) setAppleAvailable(available);
      })
      .catch(() => {
        if (mounted) setAppleAvailable(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const busy = disabled || activeProvider !== null;

  async function handleApplePress() {
    if (busy) return;
    setActiveProvider('apple');
    onLoadingChange?.(true);
    try {
      const result = await signInWithApple();
      if (result.cancelled) return;
      if (result.error) {
        Toast.show({
          type: 'error',
          text1: 'Giriş Yapılamadı',
          text2: socialAuthErrorMessage(result.error),
          position: 'top',
        });
        return;
      }
      onSuccess?.();
    } finally {
      setActiveProvider(null);
      onLoadingChange?.(false);
    }
  }

  async function handleGooglePress() {
    if (busy) return;
    setActiveProvider('google');
    onLoadingChange?.(true);
    try {
      const result = await signInWithGoogle();
      if (result.cancelled) return;
      if (result.error) {
        Toast.show({
          type: 'error',
          text1: 'Giriş Yapılamadı',
          text2: socialAuthErrorMessage(result.error),
          position: 'top',
        });
        return;
      }
      onSuccess?.();
    } finally {
      setActiveProvider(null);
      onLoadingChange?.(false);
    }
  }

  const googleLabel = mode === 'signup' ? 'Google ile Kaydol' : 'Google ile Giriş Yap';

  return (
    <View style={styles.container}>
      <View style={styles.dividerRow}>
        <View style={[styles.dividerLine, { backgroundColor: t.border }]} />
        <Text style={[styles.dividerLabel, { color: t.mutedForeground }]}>veya</Text>
        <View style={[styles.dividerLine, { backgroundColor: t.border }]} />
      </View>

      <View style={styles.buttons}>
        {appleAvailable ? (
          <View
            style={[styles.appleWrapper, busy && styles.disabled]}
            pointerEvents={busy ? 'none' : 'auto'}
          >
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={
                mode === 'signup'
                  ? AppleAuthentication.AppleAuthenticationButtonType.SIGN_UP
                  : AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN
              }
              buttonStyle={
                isDark
                  ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
                  : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
              }
              cornerRadius={Radii.md}
              style={styles.appleButton}
              onPress={handleApplePress}
            />
            {activeProvider === 'apple' ? (
              <View
                style={[
                  styles.appleLoadingOverlay,
                  { backgroundColor: isDark ? 'rgba(255,255,255,0.85)' : 'rgba(0,0,0,0.75)' },
                ]}
              >
                <ActivityIndicator color={isDark ? '#000000' : '#FFFFFF'} />
              </View>
            ) : null}
          </View>
        ) : null}

        <Pressable
          testID="social-google-button"
          accessibilityRole="button"
          accessibilityLabel={googleLabel}
          accessibilityState={{ disabled: busy }}
          disabled={busy}
          onPress={handleGooglePress}
          style={({ pressed }) => [
            styles.googleButton,
            {
              backgroundColor: t.card,
              borderColor: t.border,
            },
            pressed && { opacity: 0.9 },
            busy && styles.disabled,
          ]}
        >
          {activeProvider === 'google' ? (
            <ActivityIndicator color={t.foreground} />
          ) : (
            <>
              <GoogleLogo size={20} />
              <Text style={[styles.googleLabel, { color: t.foreground }]}>{googleLabel}</Text>
            </>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.four,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  dividerLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  buttons: {
    gap: Spacing.three,
  },
  appleWrapper: {
    position: 'relative',
    borderRadius: Radii.md,
    overflow: 'hidden',
  },
  appleButton: {
    width: '100%',
    height: 50,
  },
  appleLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleButton: {
    height: 50,
    borderRadius: Radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  googleLabel: {
    fontSize: 16,
    fontWeight: '600',
  },
  disabled: {
    opacity: 0.55,
  },
});
