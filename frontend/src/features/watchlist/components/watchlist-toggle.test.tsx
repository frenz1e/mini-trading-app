import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, onTestFinished, test, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

test('with localStorage blocked, reading it throwing, the star still adds the ticker to the watchlist and removes it, with no error', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('The operation is insecure.', 'SecurityError');
  });
  // Zustand's persist warns on every change it cannot save: a known limit.
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const consoleError = vi.spyOn(console, 'error');
  // React reports an error thrown in the star's click to the window, not to
  // the console.
  const windowError = vi.fn();
  window.addEventListener('error', windowError);
  onTestFinished(() => {
    window.removeEventListener('error', windowError);
  });
  // The watchlist's store reaches for localStorage as its module loads, as
  // on a page load: loaded afresh, with the storage blocked.
  vi.resetModules();
  const { WatchlistToggle } = await import('./watchlist-toggle');
  render(<WatchlistToggle symbol="AAPL" />);

  const star = screen.getByRole('button', { name: 'Favorite AAPL' });
  expect(star.getAttribute('aria-pressed')).toBe('false');

  fireEvent.click(star);
  expect(star.getAttribute('aria-pressed')).toBe('true');

  fireEvent.click(star);
  expect(star.getAttribute('aria-pressed')).toBe('false');
  expect(consoleError).not.toHaveBeenCalled();
  expect(windowError).not.toHaveBeenCalled();
});
