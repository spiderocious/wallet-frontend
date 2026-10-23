import { describe, expect, it } from 'vitest';

import { parseSse } from '../sse';

describe('parseSse', () => {
  it('parses complete messages and keeps the partial tail', () => {
    const { messages, rest } = parseSse('event: transfer.received\ndata: {"a":1}\n\n: ping\n\nevent: x\ndata: partial');
    expect(messages).toEqual([{ event: 'transfer.received', data: '{"a":1}' }]);
    expect(rest).toBe('event: x\ndata: partial');
  });

  it('joins multi-line data and ignores comments', () => {
    const { messages } = parseSse('data: one\ndata: two\n\n');
    expect(messages).toEqual([{ event: 'message', data: 'one\ntwo' }]);
  });

  it('keep-alive comments produce no message', () => {
    expect(parseSse(': ping\n\n').messages).toEqual([]);
  });

  it('handles CRLF', () => {
    const { messages } = parseSse('event: e\r\ndata: d\r\n\r\n');
    expect(messages).toEqual([{ event: 'e', data: 'd' }]);
  });
});
