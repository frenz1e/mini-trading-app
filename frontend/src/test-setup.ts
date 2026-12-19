import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library unmounts what a test rendered only when `afterEach` is a
// global, and Vitest does not expose globals by default.
afterEach(cleanup);

// jsdom does not scroll and reports every call to scrollTo as an error.
// React Router's ScrollRestoration scrolls the window on every navigation.
window.scrollTo = () => undefined;
