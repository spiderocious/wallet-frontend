// Local reads and writes for the wallet. The confirmed balance is whatever
// the server last said. "Available" subtracts what is still queued, so the
// user cannot promise the same naira twice before the server has spoken.
import { KV_BALANCE, type ConfirmedBalance, type LocalTransfer, type WalletDb } from '@shared/db/wallet-db';
import { toKobo } from '@shared/money';
import type { OutboxRecord } from '@shared/offline';

import { INTENT, type SendTransferPayload } from '@features/send/send.intents';

import type { TransferWire } from './wallet.api';

/**
 * Records what the server said, stamped with when it said it. An older
 * answer never overwrites a newer one: a query cached before a send must
 * not undo the balance the send's response just reported.
 */
export async function setConfirmedBalance(db: WalletDb, kobo: number, asOf = new Date()): Promise<boolean> {
  return db.transaction('rw', db.kv, async () => {
    const current = await db.getKv<ConfirmedBalance | null>(KV_BALANCE, null);
    if (current && new Date(current.as_of).getTime() > asOf.getTime()) return false;
    await db.setKv(KV_BALANCE, { balance_kobo: kobo, as_of: asOf.toISOString() });
    return true;
  });
}

export function getConfirmedBalance(db: WalletDb): Promise<ConfirmedBalance | null> {
  return db.getKv<ConfirmedBalance | null>(KV_BALANCE, null);
}

export function toLocalTransfer(t: TransferWire): LocalTransfer {
  return {
    id: t.id,
    from_user_id: t.from_user_id,
    from_name: t.from_name,
    to_user_id: t.to_user_id,
    to_name: t.to_name,
    amount_kobo: toKobo(t.amount_kobo),
    status: 'posted',
    created_at: t.created_at,
  };
}

/** Caches posted transfers from the server. Rejected ones never reach this table. */
export async function mergeTransfers(db: WalletDb, transfers: TransferWire[]): Promise<void> {
  await db.transfers.bulkPut(transfers.filter((t) => t.status === 'posted').map(toLocalTransfer));
}

/** Sum of sends still in the queue (pending or inflight). Failed ones no longer hold money. */
export function queuedOutgoingKobo(records: OutboxRecord[]): number {
  let sum = 0;
  for (const r of records) {
    if (r.type !== INTENT.sendTransfer) continue;
    if (r.status !== 'pending' && r.status !== 'inflight') continue;
    sum += (r.payload as SendTransferPayload).amount_kobo;
  }
  return sum;
}

export interface BalanceView {
  /** What the server last confirmed, or null before the first answer. */
  confirmed: number | null;
  /** Kobo held by queued sends. */
  queued: number;
  /** confirmed minus queued; what a new send may use. */
  available: number | null;
  asOf: string | null;
}

export function balanceView(confirmed: ConfirmedBalance | null, records: OutboxRecord[]): BalanceView {
  const queued = queuedOutgoingKobo(records);
  if (!confirmed) return { confirmed: null, queued, available: null, asOf: null };
  return { confirmed: confirmed.balance_kobo, queued, available: confirmed.balance_kobo - queued, asOf: confirmed.as_of };
}
