// Stubs of fetch for the tests, imported by tests only.
import { vi } from 'vitest';

// An answer to give a request, a new one for each: a body is read once.
export function answer(body: unknown, status = 200): () => Promise<Response> {
  return () => Promise.resolve(Response.json(body, { status }));
}

// jsdom has no backend: every request gets what `respond` gives, until a
// test changes it. `respond` may read the request, as a stub that answers
// by address does. Restored by `vi.unstubAllGlobals`.
export function stubFetch(respond: typeof fetch) {
  const fetchMock = vi.fn<typeof fetch>(respond);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

// A request that stays pending until the test answers it with `respond`.
export function pendingRequest() {
  let respond: (response: Response) => void = () => undefined;
  const request = new Promise<Response>((resolve) => {
    respond = resolve;
  });
  return { request: () => request, respond };
}
