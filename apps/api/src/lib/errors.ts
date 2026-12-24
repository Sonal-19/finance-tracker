import { fail } from "$/lib/utils";
import Elysia, { type ValidationError } from "elysia";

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

export async function unique<T>(fn: () => Promise<T>, message: string) {
  try {
    return await fn();
  } catch (e) {
    if (isUniqueViolation(e)) throw new AppError(409, message);
    throw e;
  }
}

function validationFailure(error: ValidationError) {
  const first = error.all[0];
  const field = first && "path" in first ? first.path : null;
  const custom =
    typeof error.customError === "string" ? error.customError : null;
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
