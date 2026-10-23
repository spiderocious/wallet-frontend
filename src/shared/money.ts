// Money is an integer count of kobo everywhere. The wire sends it as a JSON
// number, or as a string once it is too large for a double. The UI formats
// it at the last moment and parses typed naira back to kobo.

export type KoboWire = number | string;

export function toKobo(w: KoboWire): number {
  const n = typeof w === 'string' ? Number(w) : w;
  if (!Number.isFinite(n)) throw new Error(`bad kobo value: ${String(w)}`);
  return n;
}

const naira = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** ₦ with two decimals: 500000 kobo → ₦5,000.00. */
export function formatKobo(kobo: number): string {
  return naira.format(kobo / 100).replace('NGN', '₦');
}

/** Parses "1,200.50" style input to kobo, or null when it is not an amount. */
export function parseNairaToKobo(input: string): number | null {
  const cleaned = input.replace(/[₦,\s]/g, '');
  if (!/^\d+(\.\d{0,2})?$/.test(cleaned)) return null;
  const [whole = '0', frac = ''] = cleaned.split('.');
  const kobo = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  return kobo > 0 ? kobo : null;
}
