const { withPlugins } = require('@expo/config-plugins');

/**
 * Derives the reversed iOS URL scheme (`com.googleusercontent.apps.<id>`)
 * from either an explicit `EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME` or from
 * `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` (`<id>.apps.googleusercontent.com`).
 */
function resolveGoogleIosUrlScheme(env = process.env) {
  const explicit = env.EXPO_PUBLIC_GOOGLE_IOS_URL_SCHEME?.trim();
  if (explicit && explicit.startsWith('com.googleusercontent.apps.')) {
    return explicit;
  }

  const clientId = env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const suffix = '.apps.googleusercontent.com';
  if (clientId && clientId.endsWith(suffix)) {
    const prefix = clientId.slice(0, -suffix.length);
    if (prefix.length > 0) {
      return `com.googleusercontent.apps.${prefix}`;
    }
  }

  return null;
}

/**
 * Wraps `@react-native-google-signin/google-signin`'s config plugin so the iOS
 * URL scheme comes from environment variables (EAS env / `.env*`) instead of
 * hardcoding a Google Cloud client ID in tracked `app.json`.
 *
 * When neither env var is present (e.g. CI or a fresh clone before Google Cloud
 * setup), prebuild succeeds without adding a placeholder URL scheme.
 */
module.exports = function withGoogleSignIn(config) {
  const iosUrlScheme = resolveGoogleIosUrlScheme();
  if (!iosUrlScheme) {
    return config;
  }

  return withPlugins(config, [
    ['@react-native-google-signin/google-signin', { iosUrlScheme }],
  ]);
};
