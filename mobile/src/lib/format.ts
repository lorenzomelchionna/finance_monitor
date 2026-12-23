/** How numbers are shown, as on the website (`frontend/src/lib/format.ts`).
 *
 *  Written by hand instead of `toLocaleString`: Hermes leaves the locale to
 *  the phone, and drops the separator on four digits ("6744,41"). */

function decimals(value: number, min: number, max = min): string {
  const [whole, fraction = ''] = Math.abs(value).toFixed(max).split('.');
  let kept = fraction;
  while (kept.length > min && kept.endsWith('0')) kept = kept.slice(0, -1);
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, '.');
  return kept ? `${grouped},${kept}` : grouped;
}

const minus = (value: number, text: string) => (value < 0 && /[1-9]/.test(text) ? `−${text}` : text);
const sign = (value: number, text: string) =>
  !/[1-9]/.test(text) ? text : value > 0 ? `+${text}` : `−${text}`;

const SYMBOLS: Record<string, string> = { EUR: '€', USD: '$', GBP: '£' };

/** "6.595,51 €". The space doesn't break, or the € would end up alone. */
export function money(value: number, currency = 'EUR', digits = 2): string {
  return `${minus(value, decimals(value, digits))}\u00a0${SYMBOLS[currency] ?? currency}`;
}

export function amount(value: number, digits = 2): string {
  return minus(value, decimals(value, digits));
}

export function signedMoney(value: number, currency = 'EUR'): string {
  return `${sign(value, decimals(value, 2))}\u00a0${SYMBOLS[currency] ?? currency}`;
}

/** A 0..1 fraction as a signed percentage: "+17,3%". */
export function signedPercent(fraction: number, digits = 1): string {
  return `${sign(fraction, decimals(fraction * 100, digits))}%`;
}

export function signedPoints(fraction: number, digits = 2): string {
  return `${sign(fraction, decimals(fraction * 100, digits))} pt`;
}

export function percent(fraction: number, digits = 1): string {
  return `${minus(fraction, decimals(fraction * 100, digits))}%`;
}

export function quantity(value: number): string {
  return minus(value, decimals(value, 0, 4));
}

/** Axis ticks: "6,6K", "1,2M". Ticks are round, so shown exactly: rounded
 *  further, two lines close together would get the same label. */
export function compact(value: number): string {
  const size = Math.abs(value);
  if (size >= 1e6) return `${minus(value, decimals(value / 1e6, 0, 3))}M`;
  if (size >= 1e3) return `${minus(value, decimals(value / 1e3, 0, 3))}K`;
  return minus(value, decimals(value, 0, 2));
}

export function axisPercent(fraction: number): string {
  return `${minus(fraction, decimals(fraction * 100, 0, 2))}%`;
}

const MONTHS = [
  'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno',
  'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre',
];

/** "luglio 2026", from an ISO date or month. */
export function monthName(iso: string): string {
  return `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
}

export function shortDate(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

export type Tone = 'pos' | 'neg' | undefined;

export function toneOf(value: number | null | undefined): Tone {
  if (!value) return undefined;
  return value > 0 ? 'pos' : 'neg';
}
