import Elysia, { type ValidationError } from "elysia";
import { fail } from "$/lib/utils";

/** Expected failure: becomes `status(code, fail(message, data))`. */
export class AppError extends Error {
  constructor(
    readonly status:
      | 400
      | 401
      | 403
      | 404
      | 409
      | 410
      | 413
      | 415
      | 422
      | 423
      | 429
      | 502
      | 503,
    message: string,
    readonly data: unknown = null,
  ) {
    super(message);
  }
}

/** Postgres unique-violation (23505), however the driver wraps it. */
export function isUniqueViolation(e: unknown) {
  const err = e as {
    code?: string;
    errno?: string;
    cause?: { code?: string; errno?: string };
  };
  return [err.code, err.errno, err.cause?.code, err.cause?.errno].includes(
    "23505",
  );
}

/** A row still referenced elsewhere: foreign-key (23503) or RESTRICT (23001) violation. */
export function isFkViolation(e: unknown) {
  const err = e as {
    code?: string;
    errno?: string;
    cause?: { code?: string; errno?: string };
  };
  return [err.code, err.errno, err.cause?.code, err.cause?.errno].some(
    (c) => c === "23503" || c === "23001",
  );
}

/** Runs `fn`, turning a unique violation into a 409 with `message`. */
export async function unique<T>(fn: () => Promise<T>, message: string) {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, message);
    throw e;
  }
}

/** The one line a person can act on: the schema's own `error`, else the
 * first problem Elysia found. `field` is its JSON pointer (`/email`). */
function validationFailure(error: ValidationError) {
  const first = error.all[0];
  const field = first && "path" in first ? first.path : null;
  const custom =
    typeof error.customError === "string" ? error.customError : null;
  // "/paidBy/0/amount" → "Amount"
  const name = field?.split("/").filter(Boolean).at(-1);
  const label = name
    ? name
        .replace(/([a-z])([A-Z])/g, "$1 $2")
        .replace(/^./, (c) => c.toUpperCase())
    : null;
  const missing = first && "value" in first && first.value === undefined;
  return {
    ...fail(
      custom ??
        (label && missing ? `${label} is required` : null) ??
        first?.summary ??
        "Check the details and try again",
    ),
    data: { field },
  };
}

/** One error path for every route: services throw, controllers stay thin.
 * Validation failures become `fail()` like every other error; Elysia's own
 * not-found / parse responses pass through untouched. */
export const errorHandler = new Elysia({ name: "error_handler" }).onError(
  { as: "global" },
  ({ error, code, path, request, status }) => {
    if (error instanceof AppError)
      return status(error.status, { ...fail(error.message), data: error.data });
    if (code === "VALIDATION")
      return status(422, validationFailure(error as ValidationError));
    if (code === "NOT_FOUND" || code === "PARSE") return;
    console.error(`${request.method} ${path}`, error);
    return status(500, fail("Something went wrong. Please try again."));
  },
);
