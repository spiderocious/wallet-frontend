import { beforeEach, describe, expect, it } from 'vitest';

import { WalletDb } from '@shared/db/wallet-db';
import { enqueue } from '@shared/offline';

import { INTENT } from '../send.intents';
import { enqueueSend, guardSend } from '../send.repo';

let db: WalletDb;
const confirmed = { balance_kobo: 500_000, as_of: '2026-10-23T10:00:00Z' };

beforeEach(async () => {
  db = new WalletDb(`wallet-${crypto.randomUUID()}`);
  await db.open();
});

describe('guardSend', () => {
  it('refuses zero and self', () => {
    expect(guardSend({ to_phone: '08030000002', amount_kobo: 0 }, confirmed, [], '08030000001').ok).toBe(false);
    expect(guardSend({ to_phone: '0803 000 0001', amount_kobo: 100 }, confirmed, [], '08030000001').ok).toBe(false);
  });

  it('refuses when the balance is not known yet', () => {
    expect(guardSend({ to_phone: '08030000002', amount_kobo: 100 }, null, [], '08030000001').ok).toBe(false);
  });

  it('counts money already waiting in the queue', async () => {
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 300_000 });
    const records = [r];
    const ok = guardSend({ to_phone: '08030000003', amount_kobo: 200_000 }, confirmed, records, '08030000001');
    expect(ok.ok).toBe(true);
    const tooMuch = guardSend({ to_phone: '08030000003', amount_kobo: 200_001 }, confirmed, records, '08030000001');
    expect(tooMuch.ok).toBe(false);
    if (!tooMuch.ok) expect(tooMuch.message).toContain('₦3,000.00 already waiting');
  });

  it('a refused send no longer holds money', async () => {
    const r = await enqueueSend(db, { to_phone: '08030000002', amount_kobo: 400_000 });
    await db.outbox.update(r.id, { status: 'failed', lastReason: 'insufficient_balance' });
    const records = await db.outbox.toArray();
    expect(guardSend({ to_phone: '08030000003', amount_kobo: 400_000 }, confirmed, records, '08030000001').ok).toBe(true);
  });
});

describe('setConfirmedBalance', () => {
  it('an older server answer never overwrites a newer one', async () => {
    const { setConfirmedBalance, getConfirmedBalance } = await import('@features/wallet/wallet.repo');
    expect(await setConfirmedBalance(db, 450_000, new Date('2026-10-23T10:00:05Z'))).toBe(true);
    expect(await setConfirmedBalance(db, 500_000, new Date('2026-10-23T10:00:00Z'))).toBe(false);
    expect((await getConfirmedBalance(db))?.balance_kobo).toBe(450_000);
    expect(await setConfirmedBalance(db, 300_000, new Date('2026-10-23T10:00:09Z'))).toBe(true);
  });
});

describe('enqueueSend', () => {
  it('writes one intent with one key and the wire payload', async () => {
    const r = await enqueueSend(db, { to_phone: '08030000002', to_name: 'Obi', amount_kobo: 25_000 }, new Date('2026-10-23T10:00:00Z'));
    expect(r.type).toBe(INTENT.sendTransfer);
    expect(r.payload).toEqual({ to_phone: '08030000002', to_name: 'Obi', amount_kobo: 25_000, client_created_at: '2026-10-23T10:00:00.000Z' });
    expect(r.idempotencyKey).toHaveLength(36);
  });

  it('keeps sends in the order they were made', async () => {
    const a = await enqueueSend(db, { to_phone: '1', amount_kobo: 1 }, new Date(1000));
    const b = await enqueueSend(db, { to_phone: '2', amount_kobo: 2 }, new Date(2000));
    const other = await enqueue(db, { type: 'x', payload: null }, 1500);
    const ordered = await db.outbox.orderBy('createdAt').toArray();
    expect(ordered.map((r) => r.id)).toEqual([a.id, other.id, b.id]);
  });
});
