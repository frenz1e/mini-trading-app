import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';

import { ConnectionIndicator } from './connection-indicator';
import { livePrices } from '../live-prices';
import type { ConnectionStatus } from '../types';

// The indicator reads the app's instance, which never connects in tests: a
// test sets its store directly.
afterEach(() => {
  livePrices.store.setState(livePrices.store.getInitialState(), true);
});

function setStatus(status: ConnectionStatus) {
  act(() => {
    livePrices.store.setState({ status });
  });
}

test('the indicator shows an icon and "Reconnecting…" only in disconnected, inside a status region that is always there', () => {
  render(<ConnectionIndicator />);
  const region = screen.getByRole('status');
  expect(livePrices.store.getState().status).toBe('connecting');
  expect(region.childNodes).toHaveLength(0);

  setStatus('connected');
  expect(region.childNodes).toHaveLength(0);

  setStatus('disconnected');
  expect(region.textContent).toBe('Reconnecting…');
  // lucide-react hides an icon that has no accessible name of its own.
  expect(region.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');

  setStatus('connected');
  expect(screen.getByRole('status')).toBe(region);
  expect(region.childNodes).toHaveLength(0);
});
