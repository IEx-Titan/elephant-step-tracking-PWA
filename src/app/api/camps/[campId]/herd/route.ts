import type { NextRequest } from "next/server";
import { buildHerd } from "@/lib/api/builders";
import { error, json, nowFor } from "@/lib/api/http";
import { getCampData } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/camps/[campId]/herd">) {
  const { campId } = await ctx.params;
  const settings = await cookieStore.getSettings();
  const t = nowFor(req.nextUrl, settings);
  if (t instanceof Response) return t;
  const data = await getCampData(campId, t.now);
  if (!data) return error(404, `Unknown camp: ${campId}`);
  return json(buildHerd(data, t.now, t.demo, settings.rules));
}
