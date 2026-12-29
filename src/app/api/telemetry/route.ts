import type { NextRequest } from "next/server";
import { error, json } from "@/lib/api/http";
import { parseTelemetryBatch } from "@/lib/api/telemetry";
import { getDb } from "@/lib/db";
import { checkTelemetryKey } from "@/lib/telemetry/auth";
import { ingestTelemetry } from "@/lib/telemetry/ingest";

export const dynamic = "force-dynamic";

/** Any non-2xx answer means nothing was stored: keep the batch and send it again. */
export async function POST(req: NextRequest) {
  const auth = checkTelemetryKey(
    req.headers.get("authorization"),
    process.env.TELEMETRY_API_KEY,
    process.env.NODE_ENV === "production",
  );
  if (!auth.ok) return error(auth.status, auth.error);

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return error(400, "Body must be JSON");
  }

  const parsed = parseTelemetryBatch(body);
  if (!parsed.ok) return error(400, parsed.error);

  const receivedAt = new Date();
  try {
    const db = await getDb();
    // Saying "accepted" here would make the collar throw its data away.
    if (!db) return error(503, "No database connected (DATABASE_URL is not set)");
    const result = await ingestTelemetry(db, parsed.data, receivedAt);
    return json(
      { accepted: parsed.data.length, ...result, receivedAt: receivedAt.toISOString() },
      202,
    );
  } catch (e) {
    console.error("Telemetry batch failed:", e);
    return error(503, "Could not store the batch, try again");
  }
}
