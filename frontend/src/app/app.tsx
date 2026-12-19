import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { BackendStatus } from '@/features/health';

// Created once, outside rendering, so the cache outlives any re-render.
const queryClient = new QueryClient();

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <main>
        <BackendStatus />
      </main>
    </QueryClientProvider>
  );
}
