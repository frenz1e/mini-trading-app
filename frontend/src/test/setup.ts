// Runs before every test file, through Vitest's `setupFiles`: tests only.
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library unmounts what a test rendered only when `afterEach` is a
// global, and Vitest does not expose globals by default.
afterEach(cleanup);

// jsdom does not scroll and reports every call to scrollTo as an error.
// React Router's ScrollRestoration scrolls the window on every navigation,
// and the asset list's window virtualiser when it attaches to the window.
window.scrollTo = () => undefined;
