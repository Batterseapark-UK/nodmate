/** Free-plan requests should not stay open much longer than this. */
export const WAIT_CAP_MS = 25_000;

export function capWait(timeoutMs: number): number {
  if (!Number.isFinite(timeoutMs) || timeoutMs < 0) return WAIT_CAP_MS;
  return Math.min(Math.floor(timeoutMs), WAIT_CAP_MS);
}
