import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import { reactRefresh } from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

/**
 * @typedef {import('eslint/config').ConfigObject} ConfigObject
 * @typedef {{ regex: string, message: string }} ImportPattern
 */

// Import boundaries, from docs/ARCHITECTURE.md. `no-restricted-imports`
// checks the import path as written, not the file it resolves to.
//
// An import leaves its folder either through the `@/` alias or by climbing
// with `..`. A relative path is checked by counting its leading `..`: a file
// `depth` folders below a boundary may climb at most `depth` folders. Globs
// cannot count, so every depth up to MAX_DEPTH gets its own block. The last
// block also covers deeper files and holds them to its own limit: stricter
// than needed, never looser.
//
// frontend and backend need no rule against importing each other: neither
// depends on the other, so pnpm leaves the other package unresolvable and
// tsc fails such an import.
const MAX_DEPTH = 4;

/**
 * A relative path that climbs `levels` folders or more.
 * @param {number} levels
 * @returns {string}
 */
function climbing(levels) {
  return String.raw`^(?:\.\.(?:/|$)){${String(levels)}}`;
}

/**
 * Restricts the imports of every file under `root`, a glob of boundary
 * folders. Blocks that match the same file replace each other's
 * `no-restricted-imports` options instead of merging them, so `patterns`
 * holds everything the files under `root` are restricted by.
 * @param {string} root
 * @param {ImportPattern[]} patterns
 * @param {string} climbingMessage
 * @returns {ConfigObject[]}
 */
function restrictImports(root, patterns, climbingMessage) {
  /** @type {ConfigObject[]} */
  const blocks = [];
  for (let depth = 0; depth <= MAX_DEPTH; depth++) {
    const folders = '*/'.repeat(depth) + (depth === MAX_DEPTH ? '**/' : '');
    blocks.push({
      files: [`${root}/${folders}*.{ts,tsx}`],
      rules: {
        'no-restricted-imports': [
          'error',
          {
            patterns: [
              ...patterns,
              { regex: climbing(depth + 1), message: climbingMessage },
            ],
          },
        ],
      },
    });
  }
  return blocks;
}

/** @type {ImportPattern} */
const deepSliceImport = {
  regex: '^@/(?:(?:pages|features|entities)/[^/]+|shared/theme)/',
  message: 'Use the public index.ts of a slice, e.g. "@/entities/asset".',
};

const leavingModule =
  'Keep relative imports inside the module. Use "@/" to import another module.';
const leavingSrc = 'A relative import must not leave src/.';

/**
 * @param {string} root
 * @param {string} forbidden
 * @param {string[]} [ignores]
 */
function frontendImports(root, forbidden, ignores = []) {
  return restrictImports(
    `frontend/src/${root}`,
    [
      deepSliceImport,
      {
        regex: `^@/(?:${forbidden})(?:/|$)`,
        message:
          'Use relative imports within a slice and depend only on lower layers.',
      },
    ],
    leavingModule,
  ).map((block) => ({ ...block, ignores }));
}

export default defineConfig(
  globalIgnores(['**/dist/', '.claude/worktrees/']),
  {
    extends: [js.configs.recommended, tseslint.configs.strictTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true },
    },
  },
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended, reactRefresh.configs.vite()],
  },
  {
    // shadcn's components keep the structure its CLI gives them (AGENTS.md),
    // and some export their variants next to the component, as button.tsx
    // exports buttonVariants. Fast Refresh cannot update such a file in place:
    // when it changes, Vite passes the update on to the files that import it,
    // and those refresh instead.
    files: ['frontend/src/shared/ui/**/*.{ts,tsx}'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },

  restrictImports('frontend/src/{app,test}', [deepSliceImport], leavingModule),
  // Navigation tests render several pages. In the app, the only page
  // another page can show is the same fallback the router uses.
  frontendImports('pages', 'app|pages'),
  frontendImports('pages/*', 'app'),
  frontendImports('pages/*', 'app|pages(?!/not-found-page$)', [
    '**/*.test.{ts,tsx}',
    '**/test-helpers.{ts,tsx}',
  ]),
  frontendImports('features/*', 'app|pages|features'),
  frontendImports('entities/*', 'app|pages|features|entities'),
  frontendImports('shared', 'app|pages|features|entities'),
  {
    // Files directly in frontend/src, such as main.tsx.
    files: ['frontend/src/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            deepSliceImport,
            {
              regex: String.raw`^\./[^/]+/`,
              message: 'Import from a top-level folder through "@/".',
            },
            { regex: climbing(1), message: leavingSrc },
          ],
        },
      ],
    },
  },

  restrictImports('backend/src', [], leavingSrc),

  // shared is compiled by its consumers: inside it, `@/` would point to the
  // src/ of whichever package compiles it. Its own package name would resolve
  // too, through its `exports`.
  restrictImports(
    'shared/src',
    [
      {
        regex: '^@/',
        message: 'shared uses relative imports only: "@/" is not its own.',
      },
      {
        regex: '^shared(?:/|$)',
        message: 'Inside shared, import its modules by a relative path.',
      },
    ],
    leavingSrc,
  ),
  {
    // The backend hands the schemas of shared to Fastify as JSON Schema, so
    // they use no refinements, transforms or overwrites, which the conversion
    // drops or cannot convert. Matching the property also catches the
    // functions of the `z` namespace, such as `z.transform`.
    files: ['shared/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'MemberExpression[property.name=/^(?:refine|superRefine|check|transform|overwrite|preprocess|trim|toLowerCase|toUpperCase|normalize)$/]',
          message:
            'Schemas in shared must convert to JSON Schema: z.toJSONSchema drops a refinement, an overwrite or a preprocess without a warning and cannot convert a transform. Write a rule that needs more than a shape in docs/ARCHITECTURE.md.',
        },
      ],
    },
  },

  eslintConfigPrettier,
);
