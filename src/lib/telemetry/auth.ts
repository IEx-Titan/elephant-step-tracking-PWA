// The repo is public, so anyone can see where collars post. Only requests with
// the shared key may write.

import { createHash, timingSafeEqual } from "node:crypto";

export type AuthResult = { ok: true } | { ok: false; status: 401 | 503; error: string };

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Check an `Authorization: Bearer <key>` header against TELEMETRY_API_KEY. */
export function checkTelemetryKey(
  header: string | null,
  key: string | undefined,
  production: boolean,
): AuthResult {
  if (!key) {
    // Local development works without a key; a deployment must not.
    return production
      ? { ok: false, status: 503, error: "TELEMETRY_API_KEY is not set on the server" }
      : { ok: true };
  }
  const sent = header?.match(/^Bearer\s+(.+)$/i)?.[1]?.trim();
  if (sent && timingSafeEqual(digest(sent), digest(key))) return { ok: true };
  return { ok: false, status: 401, error: "Missing or wrong API key: send Authorization: Bearer <key>" };
}
