// One formatter per currency, built on its first use: a price cell
// re-renders several times a second, and building a formatter costs far
// more than formatting with it. The locale is fixed: the UI is in English,
// and the tests do not depend on the machine's locale.
const formatters = new Map<string, Intl.NumberFormat>();

// A price in its currency, `$338.12` for USD. The server rounds prices to
// the currency's minor unit, so the formatter's own rounding changes
// nothing.
export function formatPrice(price: number, currency: string): string {
  let formatter = formatters.get(currency);
  if (formatter === undefined) {
    formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency });
    formatters.set(currency, formatter);
  }
  return formatter.format(price);
}
