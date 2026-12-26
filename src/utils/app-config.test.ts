import { describe, expect, it } from '@jest/globals';

import {
  isBuildSupported,
  parseAppConfig,
  parseBuildNumber,
  resolveAppGate,
  shouldRefreshConfig,
  type AppConfig,
} from '@/utils/app-config';

const config = (over: Partial<AppConfig> = {}): AppConfig => ({
  minBuild: 22,
  latestBuild: 30,
  maintenance: null,
  ...over,
});

describe('parseAppConfig', () => {
  it('reads the documented shape', () => {
    expect(
      parseAppConfig({ ios: { minBuild: 22, latestBuild: 24 }, maintenance: null }, 'tr'),
    ).toEqual({ minBuild: 22, latestBuild: 24, maintenance: null });
    expect(
      parseAppConfig({ ios: { minBuild: 22, latestBuild: 24 }, maintenance: ' Bakım ' }, 'tr'),
    ).toEqual({ minBuild: 22, latestBuild: 24, maintenance: 'Bakım' });
  });

  it('ignores a value it does not understand instead of blocking on it', () => {
    for (const bad of ['22', 22.5, -1, 0, NaN, null, undefined, {}, []]) {
      expect(parseAppConfig({ ios: { minBuild: bad, latestBuild: bad } }, 'tr')).toEqual({
        minBuild: null,
        latestBuild: null,
        maintenance: null,
      });
    }
    expect(parseAppConfig({ ios: 'x', maintenance: true }, 'tr')).toEqual({
      minBuild: null,
      latestBuild: null,
      maintenance: null,
    });
    expect(parseAppConfig({ maintenance: '   ' }, 'tr')?.maintenance).toBeNull();
  });

  it('shows the English maintenance text only when there is maintenance', () => {
    const both = { maintenance: 'Bakım', maintenanceEn: 'Back soon' };
    expect(parseAppConfig(both, 'en')?.maintenance).toBe('Back soon');
    expect(parseAppConfig(both, 'tr')?.maintenance).toBe('Bakım');
    expect(parseAppConfig({ maintenance: 'Bakım', maintenanceEn: ' ' }, 'en')?.maintenance).toBe('Bakım');
    expect(parseAppConfig({ maintenance: null, maintenanceEn: 'Back soon' }, 'en')?.maintenance).toBeNull();
  });

  it('returns null for anything that is not an object', () => {
    for (const bad of [null, undefined, 'x', 3, true, []]) {
      expect(parseAppConfig(bad, 'tr')).toBeNull();
    }
  });
});

describe('parseBuildNumber', () => {
  it('reads whole numbers only', () => {
    expect(parseBuildNumber('24')).toBe(24);
    expect(parseBuildNumber(' 24 ')).toBe(24);
    for (const bad of ['', '0', '1.4.0', '24a', null, undefined]) {
      expect(parseBuildNumber(bad)).toBeNull();
    }
  });
});

describe('isBuildSupported', () => {
  it('blocks only a known build below a known minimum', () => {
    expect(isBuildSupported(21, 22)).toBe(false);
    expect(isBuildSupported(22, 22)).toBe(true);
    expect(isBuildSupported(23, 22)).toBe(true);
    expect(isBuildSupported(null, 22)).toBe(true);
    expect(isBuildSupported(1, null)).toBe(true);
  });
});

describe('resolveAppGate', () => {
  it('lets the user in without a config or a readable build number', () => {
    expect(resolveAppGate(null, 1)).toEqual({ kind: 'open', updateAvailable: false });
    expect(resolveAppGate(config(), null)).toEqual({ kind: 'open', updateAvailable: false });
  });

  it('separates required, suggested and current', () => {
    expect(resolveAppGate(config(), 21)).toEqual({ kind: 'update-required' });
    expect(resolveAppGate(config(), 24)).toEqual({ kind: 'open', updateAvailable: true });
    expect(resolveAppGate(config(), 30)).toEqual({ kind: 'open', updateAvailable: false });
    expect(resolveAppGate(config(), 31)).toEqual({ kind: 'open', updateAvailable: false });
  });

  it('shows maintenance to supported builds, and the update screen to the rest', () => {
    const down = config({ maintenance: 'Kısa bir çalışma' });
    expect(resolveAppGate(down, 24)).toEqual({ kind: 'maintenance', message: 'Kısa bir çalışma' });
    expect(resolveAppGate(down, 21)).toEqual({ kind: 'update-required' });
  });
});

describe('shouldRefreshConfig', () => {
  const open = { kind: 'open', updateAvailable: false } as const;

  it('asks again after the maximum age', () => {
    expect(shouldRefreshConfig(open, 1000, 1500, 600)).toBe(false);
    expect(shouldRefreshConfig(open, 1000, 1600, 600)).toBe(true);
  });

  it('asks again when never checked, when blocked and when the clock went back', () => {
    expect(shouldRefreshConfig(open, null, 1500, 600)).toBe(true);
    expect(shouldRefreshConfig({ kind: 'update-required' }, 1000, 1001, 600)).toBe(true);
    expect(shouldRefreshConfig(open, 1000, 900, 600)).toBe(true);
  });
});
