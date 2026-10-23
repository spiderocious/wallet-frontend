// Server-Sent Events over fetch. EventSource cannot send an Authorization
// header, so the stream is read by hand: one long response, parsed as it
// arrives. The parser is pure so it can be tested without a network.

export interface SseMessage {
  event: string;
  data: string;
  id?: string;
}

/**
 * Splits buffered text into complete messages. Returns what remains of the
 * buffer (a partial message) so the caller can keep it for the next chunk.
 */
export function parseSse(buffer: string): { messages: SseMessage[]; rest: string } {
  const messages: SseMessage[] = [];
  const blocks = buffer.split(/\r?\n\r?\n/);
  const rest = blocks.pop() ?? '';
  for (const block of blocks) {
    let event = 'message';
    const data: string[] = [];
    let id: string | undefined;
    for (const line of block.split(/\r?\n/)) {
      if (line === '' || line.startsWith(':')) continue; // comment or keep-alive
      const colon = line.indexOf(':');
      const field = colon === -1 ? line : line.slice(0, colon);
      let value = colon === -1 ? '' : line.slice(colon + 1);
      if (value.startsWith(' ')) value = value.slice(1);
      if (field === 'event') event = value;
      else if (field === 'data') data.push(value);
      else if (field === 'id') id = value;
    }
    if (data.length > 0) messages.push({ event, data: data.join('\n'), ...(id !== undefined && { id }) });
  }
  return { messages, rest };
}

export interface StreamOptions {
  url: string;
  token: string;
  signal: AbortSignal;
  onMessage: (m: SseMessage) => void;
  /** Called when the stream opens; useful to drop a polling fallback. */
  onOpen?: () => void;
  fetchFn?: typeof fetch;
}

/** Reads one stream until it ends or the signal aborts. Resolves on a clean end, rejects on error. */
export async function readStream(opts: StreamOptions): Promise<void> {
  const fetchFn = opts.fetchFn ?? fetch;
  const res = await fetchFn(opts.url, {
    headers: { Accept: 'text/event-stream', Authorization: `Bearer ${opts.token}` },
    signal: opts.signal,
    cache: 'no-store',
  });
  if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
  opts.onOpen?.();
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const { messages, rest } = parseSse(buffer);
    buffer = rest;
    for (const m of messages) opts.onMessage(m);
  }
}
