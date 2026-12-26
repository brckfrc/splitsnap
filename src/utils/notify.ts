import Toast from 'react-native-toast-message';

/**
 * The one way to tell the user how something went. Three kinds of feedback, and
 * when to use which:
 *
 * - **Next to the field** for input the user can correct there.
 * - **`notify`** for the result of an action: saved, joined, failed. Always at
 *   the top, clear of the keyboard and the bottom bar.
 * - **`Alert`** only when the user has to decide or allow something: deleting,
 *   signing out, confirming a payment, permissions.
 */
const SHORT_MS = 2500;
const LONG_MS = 5000;

function show(type: 'success' | 'error' | 'info', title: string, detail?: string) {
  Toast.show({
    type,
    text1: title,
    text2: detail,
    position: 'top',
    // A second line, and any failure, takes longer to read.
    visibilityTime: detail || type === 'error' ? LONG_MS : SHORT_MS,
  });
}

export const notify = {
  success: (title: string, detail?: string) => show('success', title, detail),
  error: (title: string, detail?: string) => show('error', title, detail),
  info: (title: string, detail?: string) => show('info', title, detail),
};
