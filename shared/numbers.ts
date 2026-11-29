/** Reading amounts typed by people or written by the AI; used by the server and by the slide editor. */
export const MULT: Record<string, number> = { ribu: 1e3, rb: 1e3, k: 1e3, thousand: 1e3, juta: 1e6, jt: 1e6, million: 1e6, mn: 1e6, miliar: 1e9, milyar: 1e9, billion: 1e9, bn: 1e9, triliun: 1e12, trillion: 1e12 };
/**
 * Read an amount written by a person or a model: 50000000, "Rp50,000,000" (English), "Rp50.000.000" (Indonesian),
 * "1,5" / "1.5", "Rp50 juta", "3 million", "−85", "(85)". Thousands groups of exactly three digits are thousands;
 * otherwise the last separator is the decimal point. Returns 0 only when there is no number at all.
 */
export function parseAmount(x: unknown): number {
  if (typeof x === 'number') return Number.isFinite(x) ? x : 0;
  const raw = String(x ?? '').trim();
  const m = raw.match(/(\d[\d.,]*)\s*([a-zA-Z]+)?/); if (!m) return 0;
  const s = m[1].replace(/[.,]+$/, '');
  let v: number;
  if (/^\d{1,3}([.,]\d{3})+$/.test(s) && new Set(s.replace(/\d/g, '')).size === 1) v = Number(s.replace(/[.,]/g, ''));
  else if (s.includes('.') && s.includes(',')) { const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ','; v = Number(s.split(dec === '.' ? ',' : '.').join('').replace(',', '.')); }
  else v = Number(s.replace(',', '.'));
  if (!Number.isFinite(v)) return 0;
  const word = m[2] ?? '';
  const rupiah = /\b(rp|idr)\b|rp\s*\d/i.test(raw);
  const mult = MULT[word.toLowerCase()] ?? (word === 'M' ? (rupiah ? 1e9 : 1e6) : word === 'B' ? 1e9 : word === 'T' && rupiah ? 1e12 : word === 'K' ? 1e3 : undefined);
  if (mult) v *= mult;
  const neg = /^[\s(]*[-−–]|^\(|^rp\s*[-−–]/i.test(raw);
  return neg ? -v : v;
}
