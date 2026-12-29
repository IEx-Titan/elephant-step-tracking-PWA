import type { NextRequest } from "next/server";
import { error, json } from "@/lib/api/http";
import { applySettingsPatch } from "@/lib/api/settings";
import { getCamps } from "@/lib/data";
import { cookieStore } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  return json(await cookieStore.getSettings());
}

export async function PUT(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return error(400, "Body must be JSON");
  }
  const current = await cookieStore.getSettings();
  const result = applySettingsPatch(current, body, (await getCamps()).map((c) => c.id));
  if (!result.ok) return error(400, result.error);
  await cookieStore.saveSettings(result.settings);
  return json(result.settings);
}
