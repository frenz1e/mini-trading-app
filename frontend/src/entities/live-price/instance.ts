import { socket } from '@/shared/api/socket-client';

import { createLivePrices } from './live-prices';

// The app's live prices, on the app's one socket. Importing this module
// opens nothing, so tests that render the layout open no connection: the
// app's entry, main.tsx, connects it. Why there: docs/ARCHITECTURE.md,
// "Frontend: live prices".
export const { subscribeToTicks, ...livePrices } = createLivePrices(socket);
