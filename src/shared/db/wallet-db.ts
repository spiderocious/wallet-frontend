// The app's database: the offline core's four stores plus a cache of
// posted transfers. The balance lives in kv as the last server-confirmed
// number; the device never computes its own.
import type { Table } from 'dexie';

import { OfflineDatabase } from '@shared/offline';

/** A posted transfer as the server reported it. */
export interface LocalTransfer {
  id: string;
  from_user_id: string;
  from_name: string;
  to_user_id: string;
  to_name: string;
  amount_kobo: number;
  status: 'posted';
  created_at: string;
}

export interface ConfirmedBalance {
  balance_kobo: number;
  /** When the server said so, ISO. */
  as_of: string;
}

export const KV_BALANCE = 'balance';

export class WalletDb extends OfflineDatabase {
  declare transfers: Table<LocalTransfer, string>;

  constructor(name = 'wallet') {
    super(name, { transfers: 'id, created_at' });
  }
}
