import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { BackendStatus } from './backend-status';

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderBackendStatus(fetchMock: typeof fetch) {
  vi.stubGlobal('fetch', fetchMock);
  // A client per test, so tests share no cache. Retries are off, so an error
  // shows at once instead of after the retry delays.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <BackendStatus />
    </QueryClientProvider>,
  );
}

test('shows "available" when the body matches the schema', async () => {
  const fetchMock = vi.fn<typeof fetch>(() =>
    Promise.resolve(Response.json({ status: 'ok' })),
  );
  renderBackendStatus(fetchMock);

  await screen.findByText('Backend: available');
  expect(fetchMock.mock.calls[0][0]).toBe('/api/health');
});

test('shows "unavailable" when the request fails', async () => {
  renderBackendStatus(
    vi.fn<typeof fetch>(() => Promise.reject(new TypeError('Failed to fetch'))),
  );

  await screen.findByText('Backend: unavailable');
});

test('shows "unavailable" when the status is not 2xx', async () => {
  // The body is valid, so only the status makes the request fail.
  renderBackendStatus(
    vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ status: 'ok' }, { status: 503 })),
    ),
  );

  await screen.findByText('Backend: unavailable');
});

test('shows "unavailable" when the body does not match the schema', async () => {
  renderBackendStatus(
    vi.fn<typeof fetch>(() =>
      Promise.resolve(Response.json({ status: 'down' })),
    ),
  );

  await screen.findByText('Backend: unavailable');
});
