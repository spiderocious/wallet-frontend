// Wallet end to end, recorded with narration as two screens: the presenter's
// stage on a laptop and an audience member's phone. Sign up, send online,
// send twice offline, reload, reconnect and watch the stage receive in
// order, then a second device spends the money first so the server refuses
// the queued send, and finally a replay with the same key posts nothing
// twice.
//
// WALLET_WEB and WALLET_API point the same flow at a deployment.
import { expect, request, test } from '@playwright/test';

import { launch, record } from './helpers';

const WEB = process.env.WALLET_WEB ?? 'http://localhost:4174';
const API = process.env.WALLET_API ?? 'http://localhost:8081';
const PRESENTER = { username: 'feranmi', pin: '1234' };

const stamp = Date.now().toString().slice(-7);
const AUDIENCE = { name: 'Tunde Bakare', username: `tunde_${stamp}`, pin: '2468' };

test('wallet: signup, online send, offline queue, ordered drain, server refusal, idempotent replay', async () => {
  const browser = await launch();

  // ---- presenter on the projector ----------------------------------------
  const stage = await record(browser, 'wallet', { baseURL: WEB, prefix: 'stage-' });
  await stage.page.goto('/login');
  await stage.say.chapter({ n: 0, title: 'Wallet · the stage', detail: 'The presenter’s wallet on the projector. Transfers from the room land here as they drain.' }, 2600);
  await stage.say.caption('Presenter signs in and opens the stage view');
  await stage.page.getByLabel('Username').fill(PRESENTER.username);
  await stage.page.getByLabel('4-digit PIN').fill(PRESENTER.pin);
  await stage.page.getByRole('button', { name: 'Sign in' }).click();
  await expect(stage.page.getByTestId('confirmed-balance')).not.toHaveText('…');
  await stage.page.goto('/stage');
  await expect(stage.page.getByTestId('stage-balance')).not.toHaveText('…');
  await expect(stage.page.getByText('live', { exact: true })).toBeVisible();
  const received0 = Number(await stage.page.getByTestId('stage-received').textContent());
  await stage.say.caption('Waiting. "live" means a server-sent event connection is open.');
  await stage.shot('stage-waiting');

  // ---- audience member on a phone ----------------------------------------
  const phone = await record(browser, 'wallet', { mobile: true, baseURL: WEB, prefix: 'phone-' });
  const { page: p, say, shot } = phone;
  await p.goto('/signup');
  await say.chapter({ n: 0, title: 'Wallet', detail: 'A toy wallet with one rule: the device holds intent, the server holds the balance.' }, 3000);

  await say.chapter({ n: 1, title: 'Open a wallet', detail: 'Every sign-up is a balanced ledger post from the treasury: ₦5,000 in, ₦5,000 out.', term: 'append-only ledger · two rows per post' });
  await say.caption('Signing up as Tunde');
  await shot('signup');
  await p.getByLabel('Your name').fill(AUDIENCE.name);
  await p.getByLabel('Username').fill(AUDIENCE.username);
  await p.getByLabel('4-digit PIN').fill(AUDIENCE.pin);
  await p.getByRole('button', { name: 'Create wallet' }).click();
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦5,000.00');
  await expect(p.getByTestId('status-strip')).toHaveAttribute('data-online', 'true');
  await say.result('₦5,000 confirmed by the server. The phone shows what the server said, never its own arithmetic.');
  await shot('home-fresh-wallet');

  // ---- send online: the stage receives over the event stream -------------
  await say.chapter({ n: 2, title: 'Send with signal', detail: '₦500 to the presenter. The intent is queued, drained at once, and the stage hears about it over the event stream.', term: 'outbox · Idempotency-Key · SSE' });
  await say.caption('Recipient looked up by username, amount ₦500');
  await stage.say.caption('Watch "Received today" and the key tail of the newest row');
  await p.getByTestId('send-link').click();
  await p.getByLabel('Recipient username').fill(PRESENTER.username);
  await expect(p.getByText(/Sending to/)).toBeVisible();
  await p.getByLabel('Amount (₦)').fill('500');
  await shot('send-online-filled');
  await p.getByTestId('send-submit').click();
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦4,500.00');
  await expect(p.getByTestId('transfer-row').first()).toHaveAttribute('data-direction', 'out');
  await say.result('₦4,500 confirmed. The response to the send carried the new balance.');
  await shot('home-after-online-send');
  await expect(stage.page.getByTestId('stage-received')).toHaveText(String(received0 + 1));
  await expect(stage.page.getByTestId('stage-recent')).toContainText('Tunde Bakare');
  await expect(stage.page.getByText('live', { exact: true })).toBeVisible();
  await expect(p.getByText('Live updates on')).toBeVisible();
  await stage.say.result('Received over the stream, within a second of the phone sending.');
  await stage.shot('stage-first-received');

  // ---- airplane mode: two sends queue in order ----------------------------
  await say.chapter({ n: 3, title: 'Airplane mode', detail: 'Two sends with no signal. Each gets one idempotency key now, on the device. "Available" drops; "confirmed" does not.', term: 'queued = ₦1,500 · available = confirmed − queued' });
  await phone.context.setOffline(true);
  await say.caption('Probing the server by hand: unreachable');
  await p.getByTestId('status-strip').click();
  await p.getByTestId('sync-now').click();
  await expect(p.getByTestId('probe-state')).toHaveText('no connection');
  await p.getByRole('link', { name: 'Back' }).click();
  await expect(p.getByTestId('status-strip')).toHaveAttribute('data-online', 'false');
  for (const amount of ['1200', '300']) {
    await say.caption(`Queueing ₦${Number(amount).toLocaleString()} to the presenter, offline`);
    await p.getByTestId('send-link').click();
    await p.getByLabel('Recipient username').fill(PRESENTER.username);
    await expect(p.getByText(/Sending to|Offline: the name is checked/)).toBeVisible();
    await p.getByLabel('Amount (₦)').fill(amount);
    await p.getByRole('button', { name: 'Queue to send' }).click();
    await expect(p.getByTestId('status-strip')).toBeVisible();
  }
  await expect(p.getByTestId('pending-count')).toHaveText('2 waiting to send');
  await expect(p.getByTestId('available-balance')).toHaveText('Available ₦3,000.00');
  await say.result('Two in the queue, in order. Confirmed ₦4,500, available ₦3,000.');
  await shot('home-offline-two-queued');
  await stage.say.caption('Nothing arrives while the phone is offline. The queue is on the phone.');

  // ---- the local guard: cannot promise more than what is available --------
  await say.chapter({ n: 4, title: 'The local guard', detail: 'A ₦3,500 send is refused on the device: it exceeds what is available once the queue is counted. The server is still the final judge.', term: 'guard = courtesy · commit = truth' });
  await say.caption('Trying to queue ₦3,500 with ₦3,000 available');
  await p.getByTestId('send-link').click();
  await p.getByLabel('Recipient username').fill(PRESENTER.username);
  await p.getByLabel('Amount (₦)').fill('3500');
  await p.getByRole('button', { name: 'Queue to send' }).click();
  await expect(p.getByRole('alert')).toContainText('already waiting to send');
  await say.warn('Refused on the device, with the reason inline, next to the field.', 2200);
  await shot('send-offline-guard');
  await say.caption('Sending to your own username is blocked before it is even queued');
  await p.getByLabel('Recipient username').fill(AUDIENCE.username);
  await expect(p.getByText('You cannot send money to yourself.')).toBeVisible();
  await shot('send-self-blocked');
  await p.getByRole('link', { name: 'Back' }).click();

  // ---- reload offline: the queue and the balance survive ------------------
  await say.chapter({ n: 5, title: 'Reload with no network', detail: 'The shell comes from the service worker; the queue and the last confirmed balance come from IndexedDB.', term: 'cache-first shell · IndexedDB' });
  await say.caption('Reloading while offline');
  await p.reload();
  await expect(p.getByTestId('pending-count')).toHaveText('2 waiting to send');
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦4,500.00');
  await say.result('Queue and balance intact after the reload.');
  await shot('home-reloaded-offline');

  // ---- reconnect: ordered drain, stage shows every key exactly once -------
  await say.chapter({ n: 6, title: 'Signal returns', detail: 'The queue drains in strict order: ₦1,200 first, then ₦300. A send still retrying would block the one behind it, so money never overtakes money.', term: 'ordered drain · Web Lock · one key each' });
  await stage.say.caption('Two transfers should arrive, in order, with two distinct keys');
  await phone.context.setOffline(false);
  await say.caption('Reconnected. Sync now.');
  await p.getByTestId('status-strip').click();
  await p.getByTestId('sync-now').click();
  await expect(p.getByTestId('stat-pending')).toHaveText('0');
  await say.result('0 waiting. Both posted once.');
  await shot('sync-panel-drained');
  await p.getByRole('link', { name: 'Back' }).click();
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦3,000.00');
  await say.result('Confirmed ₦3,000, exactly what "available" predicted.');
  await shot('home-after-drain');
  await expect(stage.page.getByTestId('stage-received')).toHaveText(String(received0 + 3));
  const keys = Number(await stage.page.getByTestId('stage-keys').textContent());
  expect(keys).toBe(received0 + 3);
  await stage.say.result('3 received, 3 distinct keys. Equal numbers mean no retry was posted twice.', 2600);
  await stage.shot('stage-three-received');

  // ---- second device spends first; the server refuses the queued send ----
  await say.chapter({ n: 7, title: 'The server says no', detail: 'Offline, ₦2,500 is queued. Meanwhile a second device on the same account spends ₦2,900. On reconnect the server refuses the queued send at COMMIT and tells the phone the real balance.', term: 'deferred constraint · 422 insufficient_balance · balance adopted' });
  await phone.context.setOffline(true);
  await say.caption('Offline again. Queueing ₦2,500.');
  await p.getByTestId('send-link').click();
  await p.getByLabel('Recipient username').fill(PRESENTER.username);
  await p.getByLabel('Amount (₦)').fill('2500');
  await p.getByRole('button', { name: 'Queue to send' }).click();
  await expect(p.getByTestId('pending-count')).toHaveText('1 waiting to send');
  await shot('home-offline-queued-2500');

  await say.caption('A second device, online, sends ₦2,900 from the same account');
  await stage.say.caption('A second device on Tunde’s account sends ₦2,900 directly');
  const other = await request.newContext({ baseURL: API });
  const login = await other.post('/api/v1/auth/login', { data: { username: AUDIENCE.username, pin: AUDIENCE.pin } });
  const { data: session } = (await login.json()) as { data: { token: string } };
  const spend = await other.post('/api/v1/transfers', {
    headers: { Authorization: `Bearer ${session.token}`, 'Idempotency-Key': `other-device-${stamp}` },
    data: { to_username: PRESENTER.username, amount_kobo: 290_000, client_created_at: new Date().toISOString() },
  });
  expect(spend.status()).toBe(201);
  await expect(stage.page.getByTestId('stage-received')).toHaveText(String(received0 + 4));
  await stage.say.result('₦2,900 received from the other device. Tunde now has ₦100 on the server.', 2200);

  await phone.context.setOffline(false);
  await say.caption('Reconnected. The queued ₦2,500 goes to the server.');
  await p.getByTestId('status-strip').click();
  await p.getByTestId('sync-now').click();
  await expect(p.getByTestId('stat-failed')).toHaveText('1');
  await say.warn('Refused: insufficient_balance. The refusal is final; nothing retries a "no".', 2400);
  await shot('sync-panel-refused');
  await p.getByRole('link', { name: 'Back' }).click();
  await expect(p.getByTestId('queued-row')).toHaveAttribute('data-status', 'failed');
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦100.00');
  await say.result('Confirmed ₦100. The device adopted the server’s number the moment it heard it.', 2600);
  await shot('home-server-refused-real-balance');

  // ---- idempotent replay: same key twice posts once -----------------------
  await say.chapter({ n: 8, title: 'Same key, twice', detail: 'The same ₦50 request is posted twice with one Idempotency-Key, as a flaky network would. The second answer is the stored first answer, byte for byte.', term: 'idempotency row in the same transaction' });
  await stage.say.caption('Two identical POSTs with one key: the count should move by exactly one');
  const before = Number(await stage.page.getByTestId('stage-received').textContent());
  const key = `replay-${stamp}`;
  const body = { to_username: PRESENTER.username, amount_kobo: 5_000, client_created_at: new Date().toISOString() };
  const a = await other.post('/api/v1/transfers', { headers: { Authorization: `Bearer ${session.token}`, 'Idempotency-Key': key }, data: body });
  const b = await other.post('/api/v1/transfers', { headers: { Authorization: `Bearer ${session.token}`, 'Idempotency-Key': key }, data: body });
  expect(a.status()).toBe(201);
  expect(b.status()).toBe(201);
  expect(await a.text()).toBe(await b.text());
  await expect(stage.page.getByTestId('stage-received')).toHaveText(String(before + 1));
  await stage.say.result('Moved by one. The replay returned the stored response and posted nothing.', 2600);
  await stage.shot('stage-replay-posted-once');
  await say.caption('Dismissing the refused send');
  await p.getByTestId('queued-row').getByRole('button', { name: 'Dismiss' }).click();
  await expect(p.getByTestId('confirmed-balance')).toHaveText('₦50.00');
  await say.result('₦50 left. Every naira is accounted for on the server, in order.');
  await shot('home-final');

  await stage.say.outro('That was the stage', ['Every transfer arrived once, over the stream, in the order it was sent.', 'Received count always equals distinct keys.']);
  await say.outro('That was Wallet', [
    'The device holds intent; the server holds the balance.',
    'One key per send, kept across retries; the server replays, never re-posts.',
    'Strict order on money; a refusal is final and corrects the device.',
  ]);
  await phone.finish('wallet-phone-demo');
  await stage.finish('wallet-stage-demo');
  await other.dispose();
  await browser.close();
});
