// Helpers of the app's tests, imported by tests only.
import * as z from 'zod';

import { TEST_ASSETS } from '@/market/test-helpers';
import type { AssetListing } from '@/market/types';

// The market's test assets and one whose ticker has a dot, as BRK.B has in
// the market.
export const APP_TEST_ASSETS: AssetListing[] = [
  ...TEST_ASSETS,
  {
    symbol: 'BRK.B',
    name: 'Berkshire Hathaway (Class B)',
    currency: 'USD',
    referencePrice: 500,
    volatility: 0.2,
  },
];

// The fields of a log line the tests read. Pino writes each line as JSON;
// its levels are numbers, 30 for info and 50 for error.
const logEntrySchema = z.object({
  level: z.number(),
  msg: z.string().optional(),
  err: z.object({ message: z.string() }).optional(),
});

type LogEntry = z.infer<typeof logEntrySchema>;

// A logger for `buildApp`, and every line the app logs through it, in order.
export function captureLogs() {
  const entries: LogEntry[] = [];
  const logger = {
    stream: {
      write: (line: string) => {
        const entry: unknown = JSON.parse(line);
        entries.push(logEntrySchema.parse(entry));
      },
    },
  };
  return { entries, logger };
}
