// Local side of sending money: the guard and the enqueue. The guard is a
// courtesy to the user (do not promise what you do not have); the server is
// the only arbiter and may still refuse at commit.
import { balanceView } from '@features/wallet/wallet.repo';
import type { ConfirmedBalance, WalletDb } from '@shared/db/wallet-db';
import { formatKobo } from '@shared/money';
import { enqueue, type OutboxRecord } from '@shared/offline';

import { INTENT, type SendTransferPayload } from './send.intents';

export interface SendInput {
  to_username: string;
  to_name?: string;
  amount_kobo: number;
}

export type GuardResult = { ok: true } | { ok: false; message: string };

/** Checks a send against what the device knows. Never consults the network. */
export function guardSend(input: SendInput, confirmed: ConfirmedBalance | null, records: OutboxRecord[], selfUsername: string): GuardResult {
  if (input.amount_kobo <= 0) return { ok: false, message: 'Enter an amount above zero.' };
  if (input.to_username.toLowerCase() === selfUsername.toLowerCase()) return { ok: false, message: 'You cannot send money to yourself.' };
  const view = balanceView(confirmed, records);
  if (view.available === null) return { ok: false, message: 'Balance not known yet. Connect once, then you can send offline.' };
  if (input.amount_kobo > view.available) {
    const queuedNote = view.queued > 0 ? `, counting ${formatKobo(view.queued)} already waiting to send` : '';
    return { ok: false, message: `That is more than the ${formatKobo(view.available)} available${queuedNote}.` };
  }
  return { ok: true };
}

/** Writes the intent. Returns the record so the UI can show its key. */
export async function enqueueSend(db: WalletDb, input: SendInput, now = new Date()): Promise<OutboxRecord> {
  const payload: SendTransferPayload = {
    to_username: input.to_username,
    ...(input.to_name && { to_name: input.to_name }),
    amount_kobo: input.amount_kobo,
    client_created_at: now.toISOString(),
  };
  return enqueue(db, { type: INTENT.sendTransfer, payload }, now.getTime());
}
