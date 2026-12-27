// Jest has no native `Settings` module. The tests read the Turkish texts; one that
// wants English calls `Settings.set` before it loads `@/i18n`.
jest.mock('react-native/Libraries/Settings/Settings', () => {
  const values = { AppleLanguages: ['tr-TR', 'en-US'] };
  return {
    __esModule: true,
    default: {
      get: (key) => values[key],
      set: (next) => void Object.assign(values, next),
    },
  };
});
