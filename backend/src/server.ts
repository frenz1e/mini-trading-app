import * as z from 'zod';

import { buildApp } from '@/app';

const envSchema = z.object({
  BACKEND_PORT: z.coerce.number().int().min(1).max(65_535).default(3000),
  BACKEND_HOST: z.string().min(1).default('localhost'),
});

const env = envSchema.safeParse(process.env);
if (!env.success) {
  console.error(`Invalid environment:\n${z.prettifyError(env.error)}`);
  process.exit(1);
}

const app = buildApp({ logger: true });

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
