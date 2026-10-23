// The projector view. The presenter signs in on the laptop and leaves this
// page up; the audience's transfers land here as they drain.
import { useQuery } from '@tanstack/react-query';
import { Repeat, Show } from 'meemaw';
import { Link } from 'react-router-dom';

import { useLiveEvents, walletKeys } from '@features/wallet/use-wallet';
import { getStage } from '@features/wallet/wallet.api';
import { ROUTES } from '@shared/constants/routes';
import { formatKobo, toKobo } from '@shared/money';
import { useSession } from '@shared/session/session';
import { formatTime } from '@ui/format';

export function StagePage() {
  const { session } = useSession();
  const live = useLiveEvents();
  const stage = useQuery({ queryKey: walletKeys.stage, queryFn: getStage, refetchInterval: 2000, enabled: Boolean(session) });
  const s = stage.data;

  return (
    <div className="min-h-dvh bg-ink px-8 py-10 text-white">
      <div className="mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <p className="text-sm tracking-widest text-white/60 uppercase">Wallet · {s?.name ?? session?.user.name}</p>
          <div className="flex items-center gap-4 text-sm text-white/60">
            <span className="inline-flex items-center gap-2">
              <span className={`inline-block size-2 rounded-full ${live.mode === 'stream' ? 'bg-green' : 'bg-yellow'}`} />
              {live.mode === 'stream' ? 'event stream' : live.mode === 'polling' ? 'polling' : 'offline'}
            </span>
            <Link to={ROUTES.home} className="underline">
              phone view
            </Link>
          </div>
        </div>
        <h1 className="mt-6 text-sm text-white/60">Balance on the server</h1>
        <p className="text-7xl font-semibold tabular-nums" data-testid="stage-balance">
          {s ? formatKobo(toKobo(s.balance_kobo)) : '…'}
        </p>
        <div className="mt-8 grid grid-cols-2 gap-4">
          <div className="rounded-[var(--radius-lg)] border-2 border-white/40 p-6">
            <p className="text-sm text-white/60">Received today</p>
            <p className="mt-1 text-5xl font-semibold tabular-nums" data-testid="stage-received">
              {s?.received_today ?? '…'}
            </p>
          </div>
          <div className="rounded-[var(--radius-lg)] border-2 border-white/40 p-6">
            <p className="text-sm text-white/60">Distinct idempotency keys</p>
            <p className="mt-1 text-5xl font-semibold tabular-nums" data-testid="stage-keys">
              {s?.distinct_keys ?? '…'}
            </p>
            <p className="mt-1 text-xs text-white/50">Equal numbers mean no retry was posted twice.</p>
          </div>
        </div>
        <h2 className="mt-10 text-lg font-medium text-white/80">Latest</h2>
        <Show when={(s?.recent.length ?? 0) > 0} fallback={<p className="mt-2 text-white/50">Waiting for the first transfer.</p>}>
          <ul className="mt-3 divide-y divide-white/20 rounded-[var(--radius-lg)] border-2 border-white/40" data-testid="stage-recent">
            <Repeat each={s?.recent ?? []}>
              {(r) => (
                <li key={r.id} className="flex items-center justify-between px-5 py-3 text-xl">
                  <span>{r.from_name}</span>
                  <span className="font-mono text-sm text-white/50">key …{r.key_tail}</span>
                  <span className="text-sm text-white/50">{formatTime(r.created_at)}</span>
                  <span className="tabular-nums">+{formatKobo(toKobo(r.amount_kobo))}</span>
                </li>
              )}
            </Repeat>
          </ul>
        </Show>
        <Show when={stage.isError}>
          <p className="mt-4 text-sm text-red-pastel">Could not reach the server. Retrying.</p>
        </Show>
      </div>
    </div>
  );
}
