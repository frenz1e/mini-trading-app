import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Each package runs with its own config, so the `@/` alias and the
    // environment are the package's own.
    projects: ['frontend', 'backend', 'shared'],
  },
});
