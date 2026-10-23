import { Repeat, Show } from 'meemaw';
import { Link } from 'react-router-dom';

import { useOffline } from '@app/app/app.provider';
import { INTENT, type SendTransferPayload } from '@features/send/send.intents';
import { StatusStrip } from '@features/sync-status/status-strip';
import { ArrowDownLeft, ArrowUpRight, LogOut, Radio, Send, X } from '@icons';
import { ROUTES } from '@shared/constants/routes';
import type { LocalTransfer } from '@shared/db/wallet-db';
import { formatKobo } from '@shared/money';
import type { OutboxRecord } from '@shared/offline';
import { clearSession, useSession } from '@shared/session/session';
import { Badge } from '@ui/badge';
import { Card, CardTitle } from '@ui/card';
import { Empty } from '@ui/empty';
import { formatDateTime } from '@ui/format';
import { Page } from '@ui/page';

import { useBalance, useLiveEvents, useLocalTransfers, useServerRefresh } from './use-wallet';

const reasonText: Record<string, string> = {
  insufficient_balance: 'Refused by the server: not enough balance when it arrived.',
  recipient_not_found: 'No wallet with that username.',
  self_transfer: 'You cannot send to yourself.',
  attempts_exhausted: 'Gave up after repeated failures.',
  idempotency_mismatch: 'This send could not be verified and was dropped.',
};

function QueuedRow({ record, onDismiss }: Readonly<{ record: OutboxRecord; onDismiss: () => void }>) {
  const p = record.payload as SendTransferPayload;
  const failed = record.status === 'failed';
  return (
    <li className="flex items-center gap-3 rounded-[var(--radius-lg)] border-2 border-ink bg-white px-4 py-3" data-testid="queued-row" data-status={record.status}>
      <div className={`flex size-9 items-center justify-center rounded-full ${failed ? 'bg-red-pastel text-ink' : 'bg-yellow-pastel text-ink'}`}>
        <ArrowUpRight className="size-4" aria-hidden />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate font-medium text-ink">To {p.to_name ?? `@${p.to_username}`}</p>
          <Badge tone={failed ? 'danger' : 'warning'}>{failed ? 'Refused' : record.status === 'inflight' ? 'Sending' : 'Waiting to send'}</Badge>
        </div>
        <p className="truncate text-xs text-ink-muted">
          {failed ? (reasonText[record.lastReason ?? ''] ?? 'Could not be sent.') : record.attempt > 0 ? `Retrying (attempt ${record.attempt})` : 'Will send when you are back online'}
        </p>
      </div>
      <span className="font-semibold text-ink tabular-nums">{formatKobo(p.amount_kobo)}</span>
      <Show when={failed}>
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="rounded-full p-1 text-ink-muted hover:bg-surface-2">
          <X className="size-4" />
        </button>
      </Show>
    </li>
  );
}

function TransferRow({ t, me }: Readonly<{ t: LocalTransfer; me: string }>) {
  const incoming = t.to_user_id === me;
  return (
    <li className="flex items-center gap-3 rounded-[var(--radius-lg)] border-2 border-ink bg-white px-4 py-3" data-testid="transfer-row" data-direction={incoming ? 'in' : 'out'}>
      <div className={`flex size-9 items-center justify-center rounded-full ${incoming ? 'bg-green-pastel text-ink' : 'bg-surface-2 text-ink-soft'}`}>
        {incoming ? <ArrowDownLeft className="size-4" aria-hidden /> : <ArrowUpRight className="size-4" aria-hidden />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-ink">{incoming ? `From ${t.from_name}` : `To ${t.to_name}`}</p>
        <p className="text-xs text-ink-muted">{formatDateTime(t.created_at)}</p>
      </div>
      <span className={`font-semibold tabular-nums ${incoming ? 'text-green' : 'text-ink'}`}>
        {incoming ? '+' : '−'}
        {formatKobo(t.amount_kobo)}
      </span>
    </li>
  );
}

export function HomePage() {
  const { session } = useSession();
  const { db } = useOffline();
  const balance = useBalance();
  const { transfers, records } = useLocalTransfers();
  const { fromCache } = useServerRefresh();
  const live = useLiveEvents();
  const queued = records.filter((r) => r.type === INTENT.sendTransfer && r.status !== 'conflicted');
  const me = session?.user.id ?? '';

  return (
    <Page
      title={session ? session.user.name : 'Wallet'}
      banner={<StatusStrip />}
      actions={
        <>
          <Link to={ROUTES.stage} aria-label="Stage view" className="flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2">
            <Radio className="size-5" />
          </Link>
          <button type="button" onClick={() => void clearSession()} aria-label="Sign out" className="flex size-9 items-center justify-center rounded-full text-ink-soft hover:bg-surface-2">
            <LogOut className="size-5" />
          </button>
        </>
      }
    >
      <Card className="bg-brand text-white">
        <p className="text-sm text-white/80">Balance</p>
        <p className="mt-1 text-4xl font-semibold tabular-nums" data-testid="confirmed-balance">
          {balance.confirmed === null ? '…' : formatKobo(balance.confirmed)}
        </p>
        <div className="mt-3 flex items-center justify-between text-sm">
          <span className="text-white/80">
            <Show when={balance.queued > 0} fallback="Nothing waiting to send">
              {formatKobo(balance.queued)} waiting to send
            </Show>
          </span>
          <span className="font-medium" data-testid="available-balance">
            Available {balance.available === null ? '…' : formatKobo(balance.available)}
          </span>
        </div>
        <p className="mt-2 text-xs text-white/60">
          {live.mode === 'stream' ? 'Live updates on' : live.mode === 'polling' ? 'Checking for new transfers every few seconds' : 'Offline. You will catch up when you are back online.'}
        </p>
      </Card>

      <Show when={live.lastReceived !== null}>
        <div className="rounded-[var(--radius-md)] bg-green-pastel px-4 py-3 text-sm text-ink" role="status" data-testid="received-banner">
          Received {formatKobo(live.lastReceived?.amountKobo ?? 0)} from {live.lastReceived?.from}
        </div>
      </Show>

      <Link
        to={ROUTES.send}
        className="flex h-13 items-center justify-center gap-2 rounded-full bg-ink font-medium text-white hover:bg-ink/90"
        data-testid="send-link"
      >
        <Send className="size-4" aria-hidden /> Send money
      </Link>

      <Show when={fromCache}>
        <p className="rounded-[var(--radius-md)] bg-yellow-pastel px-3.5 py-2 text-sm text-ink">Showing the last history this device received.</p>
      </Show>

      <Show when={queued.length > 0}>
        <section className="flex flex-col gap-2">
          <CardTitle>In the queue</CardTitle>
          <ul className="flex flex-col gap-2">
            <Repeat each={queued}>{(r) => <QueuedRow key={r.id} record={r} onDismiss={() => void db.outbox.delete(r.id)} />}</Repeat>
          </ul>
        </section>
      </Show>

      <section className="flex flex-col gap-2">
        <CardTitle>History</CardTitle>
        <Show
          when={transfers !== undefined && transfers.length > 0}
          fallback={<Show when={transfers !== undefined}><Empty icon={<ArrowDownLeft className="size-6" />} title="No transfers yet" body="Send some of your ₦5,000 to a friend by username." /></Show>}
        >
          <ul className="flex flex-col gap-2">
            <Repeat each={transfers ?? []}>{(t) => <TransferRow key={t.id} t={t} me={me} />}</Repeat>
          </ul>
        </Show>
      </section>
    </Page>
  );
}
