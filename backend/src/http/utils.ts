import * as z from 'zod';

// A shared schema as Fastify takes it. Fastify validates requests with Ajv and
// serializes replies with fast-json-stringify, which take JSON Schema draft 7;
// Zod emits draft 2020-12 unless told otherwise.
export function toFastifySchema(schema: z.ZodType) {
  return z.toJSONSchema(schema, { target: 'draft-07' });
}
