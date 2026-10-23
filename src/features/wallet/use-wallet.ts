// Reads for the wallet feature. Screens read the device database; the
// server feeds it through a refresh query and the live event stream.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState } from 'react';

import { useOffline } from '@app/app/app.provider';
import { API_BASE, EP } from '@shared/constants/endpoints';
import type { LocalTransfer } from '@shared/db/wallet-db';
import { toKobo } from '@shared/money';
import type { OutboxRecord } from '@shared/offline';
import { useSession } from '@shared/session/session';

import { readStream } from './sse';
import { getWallet, listTransactions, type ReceivedEvent } from './wallet.api';
import { balanceView, getConfirmedBalance, mergeTransfers, setConfirmedBalance, toLocalTransfer, type BalanceView } from './wallet.repo';

export const walletKeys = {
  wallet: ['wallet'] as const,
  transactions: ['wallet', 'transactions'] as const,
  stage: ['wallet', 'stage'] as const,
};

export function useBalance(): BalanceView {
  const { db } = useOffline();
  const confirmed = useLiveQuery(() => getConfirmedBalance(db), [db]);
  const records = useLiveQuery(() => db.outbox.toArray(), [db]) ?? [];
  return balanceView(confirmed ?? null, records);
}

export function useLocalTransfers(): { transfers: LocalTransfer[] | undefined; records: OutboxRecord[] } {
  const { db } = useOffline();
  const transfers = useLiveQuery(() => db.transfers.orderBy('created_at').reverse().limit(100).toArray(), [db]);
  const records = useLiveQuery(() => db.outbox.orderBy('createdAt').reverse().toArray(), [db]) ?? [];
  return { transfers, records };
}

/** Pulls balance and history from the server when it can be reached. */
export function useServerRefresh(): { fromCache: boolean; refresh: () => void } {
  const { db, sync } = useOffline();
  const wallet = useQuery({ queryKey: walletKeys.wallet, queryFn: getWallet, enabled: sync.online !== false, refetchInterval: 15_000 });
  const txs = useQuery({ queryKey: walletKeys.transactions, queryFn: () => listTransactions(), enabled: sync.online !== false, refetchInterval: 15_000 });
  const walletData = wallet.data;
  const walletAt = wallet.dataUpdatedAt;
  const txData = txs.data;
  useEffect(() => {
    // Only the server's own answer counts. A copy the service worker kept
    // from an earlier fetch is older than whatever the device already knows.
    if (walletData && !walletData.fromCache) void setConfirmedBalance(db, toKobo(walletData.data.balance_kobo), new Date(walletAt));
  }, [db, walletData, walletAt]);
  useEffect(() => {
    if (txData && !txData.fromCache) void mergeTransfers(db, txData.data);
  }, [db, txData]);
  // The moment the probe says the server is back, ask it again rather than
  // showing the service worker's copy until the next interval.
  const online = sync.online;
  useEffect(() => {
    if (online) {
      void wallet.refetch();
      void txs.refetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch functions are stable per query
  }, [online]);
  return {
    fromCache: txData?.fromCache ?? false,
    refresh: () => {
      void wallet.refetch();
      void txs.refetch();
    },
  };
}

export interface LiveState {
  /** 'stream' when the SSE connection is open, 'polling' while it is not. */
  mode: 'stream' | 'polling' | 'offline';
  lastReceived: { from: string; amountKobo: number; at: number } | null;
}

/**
 * Keeps a server-sent event stream open and falls back to 5 s polling when
 * it cannot. A received transfer updates the balance and the history at
 * once, and is remembered so the home screen can announce it.
 */
export function useLiveEvents(): LiveState {
  const { db, sync, offline } = useOffline();
  const { session } = useSession();
  const queryClient = useQueryClient();
  const [state, setState] = useState<LiveState>({ mode: 'polling', lastReceived: null });
  const token = session?.token;
  const online = sync.online;
  const attempt = useRef(0);

  useEffect(() => {
    if (!token || online === false) {
      setState((s) => ({ ...s, mode: online === false ? 'offline' : 'polling' }));
      return;
    }
    const controller = new AbortController();
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const connect = async () => {
      try {
        await readStream({
          url: `${API_BASE}/${EP.events}`,
          token,
          signal: controller.signal,
          onOpen: () => {
            attempt.current = 0;
            setState((s) => ({ ...s, mode: 'stream' }));
          },
          onMessage: async (m) => {
            if (m.event !== 'transfer.received') return;
            const ev = JSON.parse(m.data) as ReceivedEvent;
            await db.transaction('rw', db.transfers, db.kv, async () => {
              await db.transfers.put(toLocalTransfer(ev.transfer));
              await setConfirmedBalance(db, toKobo(ev.balance_kobo));
            });
            void offline.telemetry.track('transfer.received', { id: ev.transfer.id });
            void queryClient.invalidateQueries({ queryKey: walletKeys.stage });
            setState({ mode: 'stream', lastReceived: { from: ev.transfer.from_name, amountKobo: toKobo(ev.transfer.amount_kobo), at: Date.now() } });
          },
        });
      } catch {
        // fall through to reconnect
      }
      if (stopped) return;
      setState((s) => ({ ...s, mode: 'polling' }));
      attempt.current += 1;
      const delay = Math.min(30_000, 1000 * 2 ** attempt.current) * (0.5 + Math.random() * 0.5);
      timer = setTimeout(() => void connect(), delay);
    };
    void connect();
    return () => {
      stopped = true;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [db, offline, queryClient, token, online]);

  // Polling fallback: while the stream is down and the server is reachable,
  // refetch every 5 s so a received transfer still shows up.
  const polling = state.mode === 'polling';
  useEffect(() => {
    if (!polling) return;
    const id = setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: walletKeys.wallet });
      void queryClient.invalidateQueries({ queryKey: walletKeys.transactions });
    }, 5000);
    return () => clearInterval(id);
  }, [polling, queryClient]);

  return state;
}
