import { useQuery } from '@tanstack/react-query';
import { healthResponseSchema } from 'shared';

export function useBackendHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async ({ signal }) => {
      const response = await fetch('/api/health', { signal });
      if (!response.ok) {
        throw new Error(`GET /api/health answered ${String(response.status)}`);
      }
      return healthResponseSchema.parse(await response.json());
    },
  });
}
