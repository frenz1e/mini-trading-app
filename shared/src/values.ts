import * as z from 'zod';

// The values the schemas of the contract share. Their rules:
// docs/ARCHITECTURE.md, "Values".

// A ticker, the id of a stock.
export const stockSymbolSchema = z.string().min(1);

// A price in the currency of its stock.
export const priceSchema = z.number().positive();

// A time in Unix milliseconds.
export const timestampSchema = z.int().nonnegative();
