import { describe, expect, it } from '@jest/globals';

import { apiErrorMessage, UserFacingError } from '@/utils/api-errors';
import { NETWORK_ERROR_MESSAGE } from '@/utils/async';

const FALLBACK = 'Harcama kaydedilemedi.';
const text = (message: string) => apiErrorMessage(new Error(message), FALLBACK);

describe('apiErrorMessage', () => {
  it('never shows a server text it does not know', () => {
    for (const message of [
      'duplicate key value violates unique constraint "groups_pkey"',
      'canceling statement due to statement timeout detail',
      'invalid input syntax for type uuid: "x"',
      'Internal Server Error',
      '',
    ]) {
      expect(text(message)).not.toBe(message === '' ? 'x' : message);
    }
    expect(text('duplicate key value violates unique constraint "groups_pkey"')).toBe(FALLBACK);
    expect(apiErrorMessage(null, FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage(undefined, FALLBACK)).toBe(FALLBACK);
    expect(apiErrorMessage({ code: 'X' }, FALLBACK)).toBe(FALLBACK);
  });

  it('translates what the database functions raise', () => {
    expect(text('empty_title')).toBe('Harcama için bir başlık girin.');
    expect(text('no_shares')).toBe('En az bir katılımcı seçin.');
    expect(text('share_total_mismatch')).toContain('toplamı');
    expect(text('payer_total_mismatch')).toContain('toplamı');
    expect(text('invalid_amount')).toContain('Tutar geçersiz');
    expect(text('invalid_share_amount')).toContain('Tutar geçersiz');
    expect(text('payer_not_in_group')).toContain('artık bu grupta değil');
    expect(text('expense_not_found')).toContain('bulunamadı');
    expect(text('not_group_member')).toContain('yetkiniz yok');
  });

  it('translates access, session and network failures', () => {
    expect(text('new row violates row-level security policy for table "settlements"')).toContain('yetkiniz yok');
    expect(text('JWT expired')).toContain('Oturumunuzun süresi doldu');
    expect(text('TypeError: Network request failed')).toBe(NETWORK_ERROR_MESSAGE);
    expect(text('The network connection was lost.')).toBe(NETWORK_ERROR_MESSAGE);
    expect(text('The request timed out.')).toBe(NETWORK_ERROR_MESSAGE);
  });

  it('reads plain objects too: PostgREST errors are not Error instances', () => {
    expect(apiErrorMessage({ message: 'not_group_member', code: 'P0001' }, FALLBACK)).toContain('yetkiniz yok');
  });

  it('passes a message through that was written for the user', () => {
    expect(apiErrorMessage(new UserFacingError('Apple bağlantısı iptal edilemedi.'), FALLBACK)).toBe(
      'Apple bağlantısı iptal edilemedi.',
    );
  });
});
