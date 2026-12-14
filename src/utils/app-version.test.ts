import { describe, expect, it } from '@jest/globals';

import { formatAppVersionLabel } from './app-version';

describe('formatAppVersionLabel', () => {
  it('omits the update suffix on an embedded launch', () => {
    expect(
      formatAppVersionLabel({
        version: '1.4.0',
        buildNumber: '21',
        updateId: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        isEmbeddedLaunch: true,
      }),
    ).toBe('sürüm 1.4.0 (21)');
  });

  it('appends the 6-char lowercase update id on an OTA launch', () => {
    expect(
      formatAppVersionLabel({
        version: '1.4.0',
        buildNumber: '21',
        updateId: 'A1B2C3D4-e5f6-7890-abcd-ef1234567890',
        isEmbeddedLaunch: false,
      }),
    ).toBe('sürüm 1.4.0 (21) · güncelleme a1b2c3');
  });

  it('handles missing build number cleanly', () => {
    expect(
      formatAppVersionLabel({
        version: '1.4.0',
        buildNumber: null,
        updateId: null,
        isEmbeddedLaunch: true,
      }),
    ).toBe('sürüm 1.4.0');

    expect(
      formatAppVersionLabel({
        version: '1.4.0',
        buildNumber: undefined,
        updateId: '99887766-1111-2222-3333-444455556666',
        isEmbeddedLaunch: false,
      }),
    ).toBe('sürüm 1.4.0 · güncelleme 998877');
  });

  it('omits the update suffix when updateId is missing or blank', () => {
    expect(
      formatAppVersionLabel({
        version: '1.4.0',
        buildNumber: '21',
        updateId: '   ',
        isEmbeddedLaunch: false,
      }),
    ).toBe('sürüm 1.4.0 (21)');
  });

  it('falls back to 0.0.0 when version is missing', () => {
    expect(
      formatAppVersionLabel({
        version: undefined,
        buildNumber: '1',
        updateId: null,
        isEmbeddedLaunch: true,
      }),
    ).toBe('sürüm 0.0.0 (1)');
  });
});
