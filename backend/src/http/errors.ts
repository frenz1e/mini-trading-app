import type { FastifyReply, FastifyRequest } from 'fastify';
import type { ApiErrorCode, ApiErrorResponse } from 'shared';

// The status of each code: a code has one status. docs/ARCHITECTURE.md,
// "Errors".
const STATUS: Record<ApiErrorCode, number> = {
  ASSET_NOT_FOUND: 404,
  NOT_FOUND: 404,
  INVALID_REQUEST: 400,
  INTERNAL_ERROR: 500,
};

// Thrown by a route to answer with the error body of its code.
export class ApiError extends Error {
  readonly code: ApiErrorCode;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
  }
}

// The error handler of the whole server. Fastify calls it with an error a
// route throws, with every error of its own once a request is routed, and,
// as `frameworkErrors`, with those it meets while routing: a malformed address
// or a parameter longer than its limit.
//
// A custom error handler replaces Fastify's own, which is what logs the
// error, so it is logged here, as Fastify logs it: below 500 as info.
export function handleError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof ApiError) {
    request.log.info({ err: error }, error.message);
    sendError(reply, error.code, error.message);
  } else if (isClientError(error)) {
    request.log.info({ err: error }, error.message);
    sendError(reply, 'INVALID_REQUEST', error.message);
  } else {
    // The error's own message may show the server's internals: it goes to
    // the log only.
    request.log.error({ err: error }, 'The request failed');
    sendError(reply, 'INTERNAL_ERROR', 'The server failed to answer');
  }
}

// The "not found" handler of the whole server: an address or a method with
// no route.
export function handleNotFound(
  request: FastifyRequest,
  reply: FastifyReply,
): void {
  sendError(
    reply,
    'NOT_FOUND',
    `No route for ${request.method} ${request.url}`,
  );
}

// Every error body is built here, at the status of its code.
function sendError(
  reply: FastifyReply,
  code: ApiErrorCode,
  message: string,
): void {
  const body: ApiErrorResponse = { error: { code, message } };
  reply.code(STATUS[code]).send(body);
}

// Fastify gives the errors it rejects a request with a 4xx `statusCode`: a
// failed validation, a body it cannot parse, a media type it does not take.
// Each becomes INVALID_REQUEST, at 400 whatever Fastify's own status: the
// frontend goes by the code, and the message says what was wrong.
function isClientError(error: unknown): error is Error {
  return (
    error instanceof Error &&
    'statusCode' in error &&
    typeof error.statusCode === 'number' &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  );
}
