import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    // The `@/` alias comes from the `paths` of tsconfig.json, which tsx and
    // tsdown read as well, so it is defined in one place.
    tsconfigPaths: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
