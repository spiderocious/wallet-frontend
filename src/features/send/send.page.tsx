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
  const [username, setUsername] = useState('');
  const [amount, setAmount] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handle = username.trim().toLowerCase();
  const isSelf = handle !== '' && handle === session?.user.username.toLowerCase();
  const lookup = useQuery({
    queryKey: ['lookup', handle],
    queryFn: () => lookupUser(handle),
    enabled: handle.length >= 3 && !isSelf && sync.online === true,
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
    if (handle.length < 3) {
      setError('Enter the recipient’s username.');
      return;
    }
    if (lookupMissing) {
      setError('No wallet with that username.');
      return;
    }
    const input = { to_username: handle, amount_kobo: kobo, ...(lookup.data && { to_name: lookup.data.name }) };
    const guard = guardSend(input, confirmed ?? null, records, session.user.username);
    if (!guard.ok) {
      setError(guard.message);
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const r = await enqueueSend(db, input);
      void offline.telemetry.track('transfer.queued', { id: r.id, online: sync.online });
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
          label="Recipient username"
          name="to_username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={username}
          onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, ''))}
          autoFocus
          error={isSelf ? 'You cannot send money to yourself.' : undefined}
          hint={
            lookup.data
              ? `Sending to ${lookup.data.name}`
              : lookupMissing
                ? 'No wallet with that username.'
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
        <p className="text-center text-xs text-ink-muted">Sends are safe to queue without signal. They go out in order when you are back online.</p>
      </form>
    </Page>
  );
}
