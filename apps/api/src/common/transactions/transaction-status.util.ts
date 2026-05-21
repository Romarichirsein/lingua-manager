export const LEGACY_SUCCESS_TRANSACTION_STATUSES = ['SUCCESS', 'PAID'] as const;

export type CanonicalTransactionStatus =
  | 'PENDING'
  | 'SUCCESS'
  | 'FAILED'
  | 'CANCELLED';

export function normalizeTransactionStatus(status?: string | null): string {
  const normalized = String(status || '').toUpperCase();
  if (normalized === 'PAID') {
    return 'SUCCESS';
  }
  return normalized || 'PENDING';
}

export function isSuccessfulTransactionStatus(status?: string | null): boolean {
  return normalizeTransactionStatus(status) === 'SUCCESS';
}

