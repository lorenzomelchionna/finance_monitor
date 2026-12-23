/** Parse a number typed with either a dot or a comma as decimal
 * separator. Browsers on it-IT locale accept "139,77" into a native
 * <input type="number">, but `Number()` treats the comma as invalid
 * and returns NaN — this normalizes before parsing. */
export function parseLocaleNumber(value: string): number {
  return Number(value.replace(",", "."));
}

/** Parse a sum of money, where Italian thousands separators are likely:
 * "1.000" is a thousand, "1.234,50" works, and so does "1000.5".
 * Not for prices or quantities, where "2.091" means two and a bit. */
export function parseMoney(value: string): number {
  const v = value.replace(/[\s€]/g, "");
  if (v === "") return NaN;
  return parseLocaleNumber(/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(v) ? v.replaceAll(".", "") : v);
}
