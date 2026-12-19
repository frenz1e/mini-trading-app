import { defineConfig } from 'tsdown';

// The production build: one JavaScript file that runs with
// `node dist/server.js`. The `@/` alias resolves through tsconfig.json,
// which tsdown reads by default.
export default defineConfig({
  entry: { server: 'src/server.ts' },
  platform: 'node',
  format: 'esm',
  target: 'node24',
  // `.js` as the package is `"type": "module"`; the default on Node is `.mjs`.
  fixedExtension: false,
  deps: {
    // shared is a source package, so it is compiled into the bundle. Every
    // other package stays external and is resolved from node_modules.
    alwaysBundle: ['shared'],
    // Fail the build if any package from node_modules ends up in the bundle.
    onlyBundle: [],
  },
});
