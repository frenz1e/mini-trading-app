import { act, waitFor } from '@testing-library/react';
import type { Period, PriceHistoryResponse } from 'shared';
import { expect } from 'vitest';

import { FakeSocket } from './fake-socket';
import { answer, stubFetch } from './fetch';
import { fakeAsset } from './fixtures';

export const socket = new FakeSocket();

// The day: three points a minute apart, the last one open up to `asOf`, its
// close the asset's price.
export const day: PriceHistoryResponse = {
  interval: 60_000,
  asOf: 150_000,
  candles: [
    { time: 0, open: 100, high: 101, low: 99, close: 101 },
    { time: 60_000, open: 101, high: 102, low: 100, close: 102 },
    { time: 120_000, open: 102, high: 103.5, low: 101, close: 103.5 },
  ],
};

// The week: two points two minutes apart, with another open.
const week: PriceHistoryResponse = {
  interval: 120_000,
  asOf: 150_000,
  candles: [
    { time: 0, open: 90, high: 96, low: 89, close: 95 },
    { time: 120_000, open: 95, high: 103.5, low: 94, close: 103.5 },
  ],
};

export function historyAddress(symbol: string, period: Period) {
  return `/api/assets/${symbol}/history?period=${period}`;
}

// Answers each request by its address, as the app writes it, with what
// `answers` holds for it at the time: a test changes an answer by setting
// it. An address it does not hold gets no answer, as with no backend.
function answerByAddress(
  answers: Map<string, () => Promise<Response>>,
): typeof fetch {
  return (input: RequestInfo | URL) => {
    let address: string;
    if (typeof input === 'string') {
      address = input;
    } else if (input instanceof URL) {
      address = input.href;
    } else {
      address = input.url;
    }
    const respond = answers.get(address);
    return respond === undefined
      ? Promise.reject(new TypeError('Failed to fetch'))
      : respond();
  };
}

export function stubHistories(
  symbol: string,
  {
    answers = new Map<string, () => Promise<Response>>(),
    price = 103.5,
    others = [],
  }: {
    answers?: Map<string, () => Promise<Response>>;
    price?: number;
    others?: string[];
  } = {},
) {
  const symbols = [symbol, ...others];
  const assets = symbols.map((ticker) =>
    fakeAsset(ticker, { price, asOf: day.asOf }),
  );
  answers.set('/api/assets', answer({ assets }));
  for (const listed of symbols) {
    if (!answers.has(historyAddress(listed, '1D'))) {
      answers.set(historyAddress(listed, '1D'), answer(day));
    }
    if (!answers.has(historyAddress(listed, '1W'))) {
      answers.set(historyAddress(listed, '1W'), answer(week));
    }
  }
  socket.open();
  const fetchMock = stubFetch(answerByAddress(answers));
  // How many times the period's history of the asset, or of another, was
  // requested.
  const requests = (period: Period, of = symbol) =>
    fetchMock.mock.calls.filter(
      ([input]) => input === historyAddress(of, period),
    ).length;
  return { asset: assets[0], answers, requests };
}

// A task on the real clock, inside act: what the socket's messages and the
// holds set in motion has run, and React has rendered it.
export async function settled() {
  await act(
    () =>
      new Promise<void>((resolve) => {
        setTimeout(resolve);
      }),
  );
}

export function tick(symbol: string, price: number, time: number) {
  socket.receive({ symbol, price, time });
}

// Once the page has subscribed to the ticker, the server answers with its
// latest tick, at the day's `asOf`: the proof that its ticks flow.
export async function startTicks(symbol: string) {
  await waitFor(() => {
    expect(socket.sent).toContainEqual({
      event: 'subscribe',
      symbols: [symbol],
    });
  });
  tick(symbol, 103.5, 150_000);
}
