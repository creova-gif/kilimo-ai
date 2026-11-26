/**
 * Shared timeout plumbing for outbound network calls. Every remote call
 * must carry a hard deadline — on 2G/3G links an untimed request hangs
 * forever and never reaches the offline-retry/error paths built on top.
 *
 * AbortSignal.timeout() is not guaranteed on Hermes, so timeouts are built
 * from AbortController + setTimeout and always cleared once the request
 * settles (an uncleared timer can hold the JS runtime/test worker open).
 */

/** Default deadline for a single outbound request (ms). */
export const NETWORK_TIMEOUT_MS = 30_000;

/** Larger budget for calls that upload base64 media over weak links (ms). */
export const MEDIA_UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Builds an AbortSignal that fires after `timeoutMs`. The caller MUST run
 * `clear()` once the request settles so the timer is released.
 */
export function timeoutSignal(timeoutMs: number): {
  signal: AbortSignal;
  clear: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

/** fetch() with a hard deadline; expiry surfaces as an 'AbortError'. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = NETWORK_TIMEOUT_MS
): Promise<Response> {
  const { signal, clear } = timeoutSignal(timeoutMs);
  try {
    return await fetch(url, { ...init, signal });
  } finally {
    clear();
  }
}

/** True when an error came from a timeoutSignal/AbortController abort. */
export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}
