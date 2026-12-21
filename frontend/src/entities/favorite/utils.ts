// The tickers of a saved value of the favourites: its `symbols` when that is
// a list of strings, with duplicates dropped, the first of each kept.
// Anything else, nothing saved included, gives none, as the theme ignores a
// value it does not know: a string would match tickers by substring, a
// number would break the render.
export function savedSymbols(saved: unknown): string[] {
  if (typeof saved !== 'object' || saved === null || !('symbols' in saved)) {
    return [];
  }
  const { symbols } = saved;
  return isStringList(symbols) ? [...new Set(symbols)] : [];
}

function isStringList(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === 'string')
  );
}
