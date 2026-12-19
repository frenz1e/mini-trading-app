import type { QueryStatus } from '@tanstack/react-query';

import { useBackendHealth } from './hooks/use-backend-health';

const statusText: Record<QueryStatus, string> = {
  pending: 'checking…',
  success: 'available',
  error: 'unavailable',
};

export function BackendStatus() {
  const { status } = useBackendHealth();
  return <p>Backend: {statusText[status]}</p>;
}
