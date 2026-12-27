import { NETWORK_ERROR_MESSAGE } from '@/utils/async';

/**
 * An error whose message was written for the user. `apiErrorMessage` passes it
 * through; every other error is translated or replaced by the fallback.
 */
export class UserFacingError extends Error {
  readonly name = 'UserFacingError';
}

const NOT_ALLOWED = 'Bu işlem için yetkiniz yok. Hâlâ grubun üyesi olduğunuzdan emin olun.';
const SESSION_EXPIRED = 'Oturumunuzun süresi doldu. Lütfen yeniden giriş yapın.';
const BAD_AMOUNT = 'Tutar geçersiz. Kontrol edip tekrar deneyin.';
const MEMBER_LEFT = 'Seçtiğiniz kişilerden biri artık bu grupta değil. Grubu yenileyip tekrar deneyin.';

/**
 * What the database functions and our own services raise (`raise exception
 * 'code'`), in the order they are tried. The server may put a user id or a
 * column after the code, so these match anywhere in the message.
 */
const CODES: [RegExp, string][] = [
  [/empty_title/, 'Harcama için bir başlık girin.'],
  [/empty_name/, 'Grup için bir ad girin.'],
  [/empty_code/, 'Davet kodunu girin.'],
  [/invalid_invite_code/, 'Geçersiz davet kodu veya grup bulunamadı.'],
  [/no_shares/, 'En az bir katılımcı seçin.'],
  [/no_payers/, 'Ödeyen kişiyi seçin.'],
  [/_total_mismatch/, 'Girilen tutarların toplamı harcama tutarına eşit olmalı.'],
  [/invalid_(\w+_)?amount/, BAD_AMOUNT],
  [/_not_in_group/, MEMBER_LEFT],
  [/expense_not_found/, 'Bu harcama bulunamadı. Silinmiş olabilir.'],
  [/invalid_receipt_path/, 'Fiş bu harcamaya eklenemedi. Fişi kaldırıp tekrar deneyin.'],
  [/not_group_member|not_authorized|unauthorized|row-level security|permission denied/, NOT_ALLOWED],
  [/jwt expired|invalid jwt|jwt is expired|refresh token/, SESSION_EXPIRED],
  [/network request failed|failed to fetch|network connection was lost|internet connection|timed? ?out/, NETWORK_ERROR_MESSAGE],
];

function messageOf(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const { message } = error as { message: unknown };
    if (typeof message === 'string') return message;
  }
  return '';
}

/**
 * The text to show for a failed request. Server messages are English and
 * written for developers, so an unknown one is never shown: the caller's
 * `fallback` says what did not work.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof UserFacingError) return error.message;
  const message = messageOf(error).toLowerCase();
  if (message) {
    for (const [pattern, text] of CODES) {
      if (pattern.test(message)) return text;
    }
  }
  return fallback;
}
