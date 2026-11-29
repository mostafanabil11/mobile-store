import type { ErrorRequestHandler } from "express";
import { z } from "zod";

const REASONS: Record<number, string> = {
  400: "Bad Request",
  401: "Unauthorized",
  404: "Not Found",
  409: "Conflict",
  429: "Too Many Requests",
  502: "Bad Gateway",
};

/** Thrown from handlers; turned into `{ statusCode, message, error }` like the old NestJS API. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message?: string,
  ) {
    super(message ?? REASONS[status] ?? "Error");
  }
}

export const badRequest = (m?: string) => new HttpError(400, m);
export const unauthorized = (m?: string) => new HttpError(401, m);
export const notFound = (m?: string) => new HttpError(404, m);

/** Validates request data with a Zod schema, answering 400 with the list of problems. */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const messages = result.error.issues.map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message));
    throw Object.assign(new HttpError(400), { messages });
  }
  return result.data;
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    const messages = (err as HttpError & { messages?: string[] }).messages;
    res.status(err.status).json({
      statusCode: err.status,
      message: messages ?? err.message,
      error: REASONS[err.status] ?? "Error",
    });
    return;
  }
  // Malformed JSON bodies and oversized uploads from body parsers.
  const status = typeof err?.status === "number" && err.status < 500 ? err.status : 500;
  // Drizzle wraps database errors; the useful part (e.g. "D1 DB is overloaded") is in err.cause.
  if (status === 500) console.error(err, err?.cause ? `cause: ${err.cause?.message ?? err.cause}` : "");
  res.status(status).json({
    statusCode: status,
    message: status === 500 ? "Internal server error" : err.message,
    error: REASONS[status] ?? "Error",
  });
};
