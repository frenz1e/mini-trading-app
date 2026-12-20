import * as z from 'zod';

// The codes of the error body. Their statuses: docs/ARCHITECTURE.md,
// "Errors".
const apiErrorCodeSchema = z.enum([
  'ASSET_NOT_FOUND',
  'NOT_FOUND',
  'INVALID_REQUEST',
  'INTERNAL_ERROR',
]);

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;

// The body of every answer under `/api` that is not 2xx.
export const apiErrorResponseSchema = z.object({
  error: z.object({
    code: apiErrorCodeSchema,
    message: z.string(),
  }),
});

export type ApiErrorResponse = z.infer<typeof apiErrorResponseSchema>;
