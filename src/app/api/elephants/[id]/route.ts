import type { NextRequest } from "next/server";
import { buildElephant } from "@/lib/api/builders";
import { error, json, nowFor } from "@/lib/api/http";
import { getElephantData } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/elephants/[id]">) {
  const { id } = await ctx.params;
  const settings = await cookieStore.getSettings();
  const t = nowFor(req.nextUrl, settings);
  if (t instanceof Response) return t;
  const found = await getElephantData(id, t.now);
  const body = found && buildElephant(found.data, id, t.now, t.demo, settings.rules);
  return body ? json(body) : error(404, `Unknown elephant: ${id}`);
}
