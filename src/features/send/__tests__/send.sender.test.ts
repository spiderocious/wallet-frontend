import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '@shared/api/client';
import { WalletDb } from '@shared/db/wallet-db';

import { getConfirmedBalance, setConfirmedBalance } from '@features/wallet/wallet.repo';

import { enqueueSend } from '../send.repo';
import { sendTransferIntent } from '../send.sender';

const createTransfer = vi.hoisted(() => vi.fn());
vi.mock('@features/wallet/wallet.api', () => ({ createTransfer }));

let db: WalletDb;

beforeEach(async () => {
  db = new WalletDb(`sender-${crypto.randomUUID()}`);
  await db.open();
  await setConfirmedBalance(db, 500_000);
  createTransfer.mockReset();
});

const posted = {
  id: 'tx_1',
  from_user_id: 'u_a',
  from_name: 'A',
  to_user_id: 'u_b',
  to_name: 'B',
  amount_kobo: 25_000,
  status: 'posted',
  idempotency_key: 'k',
  client_created_at: null,
  created_at: '2026-10-23T10:00:00Z',
};

describe('sendTransferIntent', () => {
  it('posts with the record key and adopts the server balance', async () => {
    createTransfer.mockResolvedValue({ transfer: posted, balance_kobo: 475_000 });
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 25_000 });
    const result = await sendTransferIntent(db, r);
    expect(result).toEqual({ ok: true });
    expect(createTransfer).toHaveBeenCalledWith(expect.objectContaining({ to_phone: '08030000002', amount_kobo: 25_000 }), r.idempotencyKey);
    expect((await getConfirmedBalance(db))?.balance_kobo).toBe(475_000);
    expect(await db.transfers.get('tx_1')).toMatchObject({ amount_kobo: 25_000, status: 'posted' });
  });

  it('insufficient balance is final and corrects the local balance', async () => {
    createTransfer.mockRejectedValue(
      new ApiError({ reason: 'insufficient_balance', message: 'no', status: 422, data: { balance_kobo: '120000' } }),
    );
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 25_000 });
    const result = await sendTransferIntent(db, r);
    expect(result).toEqual({ ok: false, retry: false, reason: 'insufficient_balance' });
    expect((await getConfirmedBalance(db))?.balance_kobo).toBe(120_000);
  });

  it('a 503 is retried and a Retry-After is honoured', async () => {
    createTransfer.mockRejectedValue(new ApiError({ reason: 'chaos_injected', message: 'x', status: 503, retryAfterMs: 2000 }));
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 25_000 });
    expect(await sendTransferIntent(db, r)).toEqual({ ok: false, retry: true, reason: 'chaos_injected', retryAfterMs: 2000 });
  });

  it('a network failure is retried', async () => {
    createTransfer.mockRejectedValue(new ApiError({ reason: 'network', message: 'x', status: 0 }));
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 25_000 });
    expect(await sendTransferIntent(db, r)).toMatchObject({ ok: false, retry: true });
  });

  it('recipient not found is final', async () => {
    createTransfer.mockRejectedValue(new ApiError({ reason: 'recipient_not_found', message: 'x', status: 404 }));
    const r = await enqueueSend(db, { to_phone: '0000000', amount_kobo: 25_000 });
    expect(await sendTransferIntent(db, r)).toEqual({ ok: false, retry: false, reason: 'recipient_not_found' });
  });
});
