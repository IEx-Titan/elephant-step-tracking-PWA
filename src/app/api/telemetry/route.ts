import type { NextRequest } from "next/server";
import { error, json } from "@/lib/api/http";
import { parseTelemetryBatch } from "@/lib/api/telemetry";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return error(400, "Body must be JSON");
  }

  const parsed = parseTelemetryBatch(body);
  if (!parsed.ok) return error(400, parsed.error);

  // TODO: persist `parsed.data` once a database is connected.
  return json(
    {
      accepted: parsed.data.length,
      receivedAt: new Date().toISOString(),
    },
    202,
  );
}
