import { useQuery } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import { Show } from 'meemaw';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { useOffline } from '@app/app/app.provider';
import { useBalance } from '@features/wallet/use-wallet';
import { lookupUser } from '@features/wallet/wallet.api';
import { getConfirmedBalance } from '@features/wallet/wallet.repo';
import { ApiError } from '@shared/api/client';
import { ROUTES } from '@shared/constants/routes';
import { formatKobo, parseNairaToKobo } from '@shared/money';
import { useSession } from '@shared/session/session';
import { Button } from '@ui/button';
import { Field } from '@ui/field';
import { InlineError } from '@ui/inline-error';
import { Page } from '@ui/page';

import { enqueueSend, guardSend } from './send.repo';

export function SendPage() {
  const navigate = useNavigate();
  const { db, offline, sync } = useOffline();
  const { session } = useSession();
  const balance = useBalance();
  const confirmed = useLiveQuery(() => getConfirmedBalance(db), [db]);
  const records = useLiveQuery(() => db.outbox.toArray(), [db]) ?? [];
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const digits = phone.replace(/\D/g, '');
  const lookup = useQuery({
    queryKey: ['lookup', digits],
    queryFn: () => lookupUser(digits),
    enabled: digits.length >= 7 && sync.online === true,
    staleTime: 60_000,
  });
  const lookupMissing = lookup.error instanceof ApiError && lookup.error.status === 404;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    const kobo = parseNairaToKobo(amount);
    if (kobo === null) {
      setError('Enter an amount like 250 or 1,200.50.');
      return;
    }
    if (digits.length < 7) {
      setError('Enter the recipient’s phone number.');
      return;
    }
    if (lookupMissing) {
      setError('No wallet with that phone number.');
      return;
    }
    const input = { to_phone: digits, amount_kobo: kobo, ...(lookup.data && { to_name: lookup.data.name }) };
    const guard = guardSend(input, confirmed ?? null, records, session.user.phone);
    if (!guard.ok) {
      setError(guard.message);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const r = await enqueueSend(db, input);
      void offline.telemetry.track('transfer.queued', { key_tail: r.idempotencyKey.slice(-6), online: sync.online });
      void offline.sync.drain();
      navigate(ROUTES.home, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save on this device.');
      setSaving(false);
    }
  }

  return (
    <Page title="Send money" back={ROUTES.home}>
      <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-5" noValidate>
        <div className="rounded-[var(--radius-md)] bg-surface-2 px-4 py-3 text-sm text-ink-soft">
          Available {balance.available === null ? '…' : formatKobo(balance.available)}
          <Show when={balance.queued > 0}> · {formatKobo(balance.queued)} already waiting to send</Show>
        </div>
        <Field
          label="Recipient phone"
          name="to_phone"
          type="tel"
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          autoFocus
          hint={
            lookup.data
              ? `Sending to ${lookup.data.name}`
              : lookupMissing
                ? 'No wallet with that number.'
                : sync.online === false
                  ? 'Offline: the name is checked when it sends.'
                  : undefined
          }
        />
        <Field label="Amount (₦)" name="amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="500" />
        <InlineError message={error} />
        <Button type="submit" size="lg" loading={saving} data-testid="send-submit">
          {sync.online === false ? 'Queue to send' : 'Send'}
        </Button>
        <p className="text-center text-xs text-ink-muted">
          Each send gets one idempotency key on this device. Retries reuse it, so the server posts it once.
        </p>
      </form>
    </Page>
  );
}
