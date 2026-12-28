import type { AxiosError } from "axios";

/** The shape of an error thrown by the axios client: the backend's JSON body, when there is one. */
export type ApiError = AxiosError<{ message?: string; error?: string; data?: unknown; code?: string }>;

/** Narrows a caught value for reading `response`, `message` etc. (it may not be an axios error at all). */
export const asApiError = (caught: unknown) => caught as ApiError;

/**
 * A message to show for a caught value: the rejected string from a thunk's `.unwrap()`, the
 * backend's message from an axios error, an Error's message, or else `fallback`. Always a string.
 */
export function errorText(caught: unknown, fallback: string): string {
  if (typeof caught === "string") return caught.trim() || fallback;
  if (!caught || typeof caught !== "object") return fallback;
  const e = caught as ApiError;
  const body = e.response?.data;
  if (body?.message) return body.message;
  if (body?.error) return body.error;
  // An axios error's own message ("Request failed with status code 500") is not for people.
  if (!e.isAxiosError && typeof e.message === "string" && e.message) return e.message;
  return fallback;
}
