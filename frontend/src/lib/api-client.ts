import { apiErrorResponseSchema, type ApiErrorCode } from 'shared';

// A schema is taken by its `parse`, which throws on a value that does not
// match: zod is a dependency of shared, not of the frontend, and parsing
// needs nothing else.
interface Schema<T> {
  parse(value: unknown): T;
}

// A request that failed. `code` is the code of the error body, or undefined
// when there was no answer or its body failed its schema.
export class ApiError extends Error {
  readonly code: ApiErrorCode | undefined;

  constructor(
    message: string,
    code: ApiErrorCode | undefined,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'ApiError';
    this.code = code;
  }
}

/**
 * GETs an address under /api and reads the answer as docs/ARCHITECTURE.md,
 * "HTTP and the socket between the frontend and the backend", says: a 2xx by
 * the route's schema, any other status by the error schema. Throws an
 * ApiError with the error body's code, or with none for no answer, a body
 * that is not JSON or one that fails its schema.
 */
export async function requestApi<T>(
  path: string,
  schema: Schema<T>,
  signal?: AbortSignal,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal });
  } catch (error) {
    throw new ApiError(`GET ${path}: no answer`, undefined, { cause: error });
  }
  const answer = `GET ${path}: ${String(response.status)}`;

  let body: unknown;
  try {
    body = await response.json();
  } catch (error) {
    throw new ApiError(`${answer} with a body that is not JSON`, undefined, {
      cause: error,
    });
  }

  if (response.ok) {
    try {
      return schema.parse(body);
    } catch (error) {
      throw new ApiError(
        `${answer} with a body that fails its schema`,
        undefined,
        { cause: error },
      );
    }
  }

  const result = apiErrorResponseSchema.safeParse(body);
  if (!result.success) {
    throw new ApiError(
      `${answer} with a body that fails the error schema`,
      undefined,
      { cause: result.error },
    );
  }
  throw new ApiError(result.data.error.message, result.data.error.code);
}
