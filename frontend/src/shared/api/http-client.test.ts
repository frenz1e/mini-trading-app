import { assetListResponseSchema, type ApiErrorCode } from 'shared';
import { afterEach, expect, test, vi } from 'vitest';

import { stubFetch } from '@/test/fetch';

import { ApiError, requestApi } from './http-client';

afterEach(() => {
  vi.unstubAllGlobals();
});

const assets = {
  assets: [
    {
      symbol: 'AAPL',
      name: 'Apple Inc.',
      currency: 'USD',
      price: 190,
      asOf: 1_000,
    },
  ],
};

// The code of the error the request fails with.
async function failureCode(): Promise<ApiErrorCode | undefined> {
  try {
    await requestApi('/api/assets', assetListResponseSchema);
  } catch (error) {
    expect(error).toBeInstanceOf(ApiError);
    return error instanceof ApiError ? error.code : undefined;
  }
  throw new Error('The request did not fail');
}

test('the request gives the data of a 2xx that passes its schema and the code of a non-2xx with the error body; any other answer, or none, is an error without a code', async () => {
  const fetchMock = stubFetch(() => Promise.resolve(Response.json(assets)));
  await expect(
    requestApi('/api/assets', assetListResponseSchema),
  ).resolves.toStrictEqual(assets);
  expect(fetchMock).toHaveBeenCalledWith('/api/assets', expect.anything());

  stubFetch(() =>
    Promise.resolve(
      Response.json(
        { error: { code: 'INTERNAL_ERROR', message: 'The market failed' } },
        { status: 500 },
      ),
    ),
  );
  expect(await failureCode()).toBe('INTERNAL_ERROR');

  const withoutCode: [string, () => Promise<Response>][] = [
    [
      'a 2xx that fails its schema',
      () => Promise.resolve(Response.json({ assets: [{ symbol: 'AAPL' }] })),
    ],
    [
      'a 2xx that is not JSON',
      () => Promise.resolve(new Response('<html></html>')),
    ],
    [
      'a non-2xx whose error body has a code outside the contract',
      () =>
        Promise.resolve(
          Response.json(
            { error: { code: 'TEAPOT', message: 'Bad' } },
            { status: 500 },
          ),
        ),
    ],
    [
      'a non-2xx with another body',
      () => Promise.resolve(Response.json({ message: 'Bad' }, { status: 502 })),
    ],
    [
      'a non-2xx with no body',
      () => Promise.resolve(new Response(null, { status: 500 })),
    ],
    ['no answer', () => Promise.reject(new TypeError('Failed to fetch'))],
  ];
  for (const [kind, respond] of withoutCode) {
    stubFetch(respond);
    expect(await failureCode(), kind).toBeUndefined();
  }
});
