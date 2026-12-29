import type { NextRequest } from "next/server";
import { buildAlerts } from "@/lib/api/builders";
import { error, json, nowFor } from "@/lib/api/http";
import { getCampData } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const settings = await cookieStore.getSettings();
  const t = nowFor(req.nextUrl, settings);
  if (t instanceof Response) return t;
  const filter = params.get("filter") ?? "unread";
  if (filter !== "unread" && filter !== "all") return error(400, "filter must be unread or all");
  const campId = params.get("campId") ?? settings.campId;
  const data = await getCampData(campId, t.now);
  if (!data) return error(404, `Unknown camp: ${campId}`);
  const read = await cookieStore.getReadIds();
  return json(buildAlerts(data, t.now, t.demo, settings.rules, read, filter));
}
