import type { NextRequest } from "next/server";
import { unreadAlertIds } from "@/lib/api/builders";
import { error, noContent, nowFor } from "@/lib/api/http";
import { getCampData } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const settings = await cookieStore.getSettings();
  const t = nowFor(req.nextUrl, settings);
  if (t instanceof Response) return t;
  const campId = req.nextUrl.searchParams.get("campId") ?? settings.campId;
  const data = await getCampData(campId, t.now);
  if (!data) return error(404, `Unknown camp: ${campId}`);
  const read = await cookieStore.getReadIds();
  await cookieStore.markRead(unreadAlertIds(data, t.now, settings.rules, read), t.now);
  return noContent();
}
