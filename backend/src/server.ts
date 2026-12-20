import * as z from 'zod';

import { buildApp } from '@/app';
import { ASSETS } from '@/market/constants';
import { createSimulatedMarket } from '@/market/simulated-market';

const envSchema = z.object({
  BACKEND_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  BACKEND_HOST: z.string().min(1).default('localhost'),
});

const env = envSchema.safeParse(process.env);
if (!env.success) {
  console.error(`Invalid environment:\n${z.prettifyError(env.error)}`);
  process.exit(1);
}

// Generating a year of history for every asset takes up to about a second,
// so the server answers that long after the start.
const market = createSimulatedMarket({
  assets: ASSETS,
  now: () => Date.now(),
  random: () => Math.random(),
});
const stopMarket = market.start();

const app = buildApp(market, { logger: true });
app.addHook('onClose', () => {
  stopMarket();
});

function shutDown(signal: NodeJS.Signals) {
  app.log.info(`${signal} received, closing the server`);
  app.close().catch((error: unknown) => {
    app.log.error(error, 'Failed to close the server');
    process.exitCode = 1;
  });
}

// `once`: a second signal falls through to Node's default and ends the
// process at once, in case closing hangs.
process.once('SIGINT', shutDown);
process.once('SIGTERM', shutDown);

try {
  await app.listen({
    port: env.data.BACKEND_PORT,
    host: env.data.BACKEND_HOST,
  });
} catch (error) {
  app.log.fatal(error, 'Failed to start the server');
  process.exit(1);
}
