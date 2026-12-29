/**
 * Encrypt every connection that leaves this machine. Hosts hand out connection
 * strings without `sslmode` (Supabase does), and the driver would then send
 * everything in the clear. `uselibpqcompat` gives `require` its usual meaning,
 * encrypt without checking the certificate, since Supabase signs its own. An
 * `sslmode` already in the string wins.
 */
export function withTls(connectionString: string): string {
  const url = new URL(connectionString);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (local || url.searchParams.has("sslmode")) return connectionString;
  url.searchParams.set("uselibpqcompat", "true");
  url.searchParams.set("sslmode", "require");
  return url.toString();
}
