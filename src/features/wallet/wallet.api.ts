// Server calls for the wallet. Wire shapes copied from the backend.
import { get, getPage, getWithOrigin, post } from '@shared/api/client';
import type { PageMeta } from '@shared/api/types';
import { EP } from '@shared/constants/endpoints';
import type { KoboWire } from '@shared/money';

export interface TransferWire {
  id: string;
  from_user_id: string;
  from_name: string;
  to_user_id: string;
  to_name: string;
  amount_kobo: KoboWire;
  status: 'posted' | 'rejected';
  idempotency_key: string | null;
  client_created_at: string | null;
  created_at: string;
}

export interface CreateTransferRequest {
  to_username: string;
  amount_kobo: number;
  client_created_at: string;
}

export interface CreateTransferResponse {
  transfer: TransferWire;
  balance_kobo: KoboWire;
}

export interface WalletResponse {
  id: string;
  balance_kobo: KoboWire;
}

export interface ReceivedEvent {
  transfer: TransferWire;
  balance_kobo: KoboWire;
}

export interface Lookup {
  id: string;
  name: string;
}

export interface StageRow {
  id: string;
  from_name: string;
  amount_kobo: KoboWire;
  key_tail: string;
  created_at: string;
}

export interface Stage {
  name: string;
  balance_kobo: KoboWire;
  received_today: number;
  distinct_keys: number;
  recent: StageRow[];
}

export function getWallet(): Promise<{ data: WalletResponse; fromCache: boolean }> {
  return getWithOrigin<WalletResponse>(EP.wallet);
}

export function listTransactions(cursor?: string, limit = 50): Promise<{ data: TransferWire[]; meta: PageMeta; fromCache: boolean }> {
  return getPage<TransferWire[]>(EP.transactions, { searchParams: { limit, ...(cursor && { cursor }) } });
}

export function createTransfer(body: CreateTransferRequest, idempotencyKey: string): Promise<CreateTransferResponse> {
  return post<CreateTransferResponse>(EP.transfers, body, idempotencyKey);
}

export function lookupUser(username: string): Promise<Lookup> {
  return get<Lookup>(EP.users, { searchParams: { username } });
}

export function getStage(): Promise<Stage> {
  return get<Stage>(EP.stage);
}
