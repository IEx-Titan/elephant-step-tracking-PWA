import { cookies } from "next/headers";
import { getCamps } from "@/lib/data";
import {
  READ_COOKIE,
  SETTINGS_COOKIE,
  addReadIds,
  decodeReadIds,
  decodeSettings,
  encodeReadIds,
  encodeSettings,
} from "./codec";
import type { Store } from ".";

const OPTIONS = {
  path: "/",
  maxAge: 60 * 60 * 24 * 365,
  sameSite: "lax" as const,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
};

export const cookieStore: Store = {
  async getSettings() {
    const jar = await cookies();
    const ids = (await getCamps()).map((c) => c.id);
    return decodeSettings(jar.get(SETTINGS_COOKIE)?.value, ids);
  },
  async saveSettings(settings) {
    (await cookies()).set(SETTINGS_COOKIE, encodeSettings(settings), OPTIONS);
  },
  async getReadIds() {
    const jar = await cookies();
    return decodeReadIds(jar.get(READ_COOKIE)?.value, new Date());
  },
  async markRead(ids, now) {
    const jar = await cookies();
    const current = decodeReadIds(jar.get(READ_COOKIE)?.value, now);
    jar.set(READ_COOKIE, encodeReadIds(addReadIds(current, ids, now)), OPTIONS);
  },
};
