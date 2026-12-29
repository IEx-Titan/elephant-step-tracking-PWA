import type { NextRequest } from "next/server";
import { unreadAlertIds } from "@/lib/api/builders";
import { error, noContent, nowFor } from "@/lib/api/http";
import { getElephantData } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/elephants/[id]/checked">) {
  const { id } = await ctx.params;
  const settings = await cookieStore.getSettings();
  const t = nowFor(req.nextUrl, settings);
  if (t instanceof Response) return t;
  const found = await getElephantData(id, t.now);
  if (!found) return error(404, `Unknown elephant: ${id}`);
  const read = await cookieStore.getReadIds();
  const ids = unreadAlertIds(found.data, t.now, settings.rules, read, id);
  await cookieStore.markRead(ids, t.now);
  return noContent();
}
