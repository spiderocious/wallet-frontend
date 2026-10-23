// Turns a queued send into POST /transfers and the answer into a SendResult.
// Whatever the server says about the balance is written down as truth.
import { createTransfer } from '@features/wallet/wallet.api';
import { setConfirmedBalance, toLocalTransfer } from '@features/wallet/wallet.repo';
import { ApiError } from '@shared/api/client';
import type { WalletDb } from '@shared/db/wallet-db';
import { toKobo, type KoboWire } from '@shared/money';
import type { OutboxRecord, SendResult } from '@shared/offline';

import { INTENT, type SendTransferPayload } from './send.intents';

export const SEND_REASON = {
  insufficientBalance: 'insufficient_balance',
  recipientNotFound: 'recipient_not_found',
  selfTransfer: 'self_transfer',
} as const;

export async function sendTransferIntent(db: WalletDb, record: OutboxRecord): Promise<SendResult> {
  if (record.type !== INTENT.sendTransfer) return { ok: false, retry: false, reason: 'unknown_intent' };
  const p = record.payload as SendTransferPayload;
  try {
    const res = await createTransfer({ to_username: p.to_username, amount_kobo: p.amount_kobo, client_created_at: p.client_created_at }, record.idempotencyKey);
    await db.transaction('rw', db.transfers, db.kv, async () => {
      await db.transfers.put(toLocalTransfer(res.transfer));
      await setConfirmedBalance(db, toKobo(res.balance_kobo));
    });
    return { ok: true };
  } catch (err) {
    if (!(err instanceof ApiError)) return { ok: false, retry: true, reason: err instanceof Error ? err.name : 'unknown' };
    if (err.reason === SEND_REASON.insufficientBalance) {
      // The refusal carries the real balance; the device adopts it at once.
      const data = err.data as { balance_kobo?: KoboWire } | undefined;
      if (data?.balance_kobo !== undefined) await setConfirmedBalance(db, toKobo(data.balance_kobo));
      return { ok: false, retry: false, reason: err.reason };
    }
    if (err.isRetryable) {
      return { ok: false, retry: true, reason: err.reason, ...(err.retryAfterMs !== undefined && { retryAfterMs: err.retryAfterMs }) };
    }
    return { ok: false, retry: false, reason: err.reason };
  }
}
