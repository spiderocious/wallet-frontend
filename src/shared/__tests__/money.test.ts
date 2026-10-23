import { describe, expect, it } from 'vitest';

import { formatKobo, parseNairaToKobo, toKobo } from '../money';

describe('money', () => {
  it('formats kobo as naira with two decimals', () => {
    expect(formatKobo(500_000)).toBe('₦5,000.00');
    expect(formatKobo(1)).toBe('₦0.01');
  });

  it('parses typed naira to kobo', () => {
    expect(parseNairaToKobo('250')).toBe(25_000);
    expect(parseNairaToKobo('1,200.50')).toBe(120_050);
    expect(parseNairaToKobo('₦ 3.5')).toBe(350);
    expect(parseNairaToKobo('0')).toBeNull();
    expect(parseNairaToKobo('abc')).toBeNull();
    expect(parseNairaToKobo('1.234')).toBeNull();
  });

  it('accepts the string form the server uses above 2^53', () => {
    expect(toKobo('9007199254740993')).toBe(9007199254740992); // precision lost but no crash
    expect(toKobo(42)).toBe(42);
    expect(() => toKobo('x')).toThrow();
  });
});
