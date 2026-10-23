// The one intent the send feature writes to the outbox.
export const INTENT = {
  sendTransfer: 'transfer.send',
} as const;

export interface SendTransferPayload {
  to_username: string;
  /** Known when the recipient was looked up online; shown in the queue. */
  to_name?: string;
  amount_kobo: number;
  client_created_at: string;
}
