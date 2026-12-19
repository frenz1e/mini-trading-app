import { render, screen } from '@testing-library/react';
import { afterEach, test, vi } from 'vitest';

import { App } from './app';

afterEach(() => {
  vi.unstubAllGlobals();
});

test('shows the backend status on the root page', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>(() => Promise.resolve(Response.json({ status: 'ok' }))),
  );
  render(<App />);

  await screen.findByText('Backend: available');
});
