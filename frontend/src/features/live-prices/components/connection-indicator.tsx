import { WifiOffIcon } from 'lucide-react';
import { useStore } from 'zustand';

import { livePrices } from '../live-prices';

// Shows only a lost connection; nothing while connecting or connected.
export function ConnectionIndicator() {
  const disconnected = useStore(
    livePrices.store,
    (state) => state.status === 'disconnected',
  );

  // The status region is always present, so that screen readers announce
  // what appears in it.
  return (
    <div
      role="status"
      className="flex items-center gap-2 text-sm text-muted-foreground"
    >
      {disconnected && (
        <>
          <WifiOffIcon className="size-4" />
          Reconnecting…
        </>
      )}
    </div>
  );
}
