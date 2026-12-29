// iPad split view selection. Pure: strings in, strings out.
// The selected elephant lives in the URL: the route on the Elephants tab
// (/elephants/[id]) and the `e` search param on the Alerts and Settings tabs.

import type { HerdRow } from "@/lib/api/types";
import { compareRows } from "./view";

export type Tab = "elephants" | "alerts" | "settings";

/** Matches Tailwind's `md` breakpoint, where the sidebar + detail pane layout starts. */
export const WIDE_QUERY = "(min-width: 768px)";
export const SELECTION_PARAM = "e";
/** Collar number, at least two digits. Whether it exists is up to the API. */
export const ELEPHANT_ID = /^\d{2,16}$/;

/** A valid elephant id from a search param value, else null. */
export function parseSelectedId(value: string | string[] | null | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return v && ELEPHANT_ID.test(v) ? v : null;
}

/** First elephant in "needs attention" order, over the whole herd. */
export function defaultSelectedId(rows: readonly HerdRow[]): string | null {
  if (rows.length === 0) return null;
  return [...rows].sort(compareRows("attention"))[0].id;
}

/** Where a tab links to, keeping the selected elephant. */
export function tabHref(tab: Tab, selectedId: string | null | undefined, wide: boolean): string {
  if (tab === "elephants") return wide && selectedId ? `/elephants/${selectedId}` : "/";
  return selectedId ? `/${tab}?${SELECTION_PARAM}=${selectedId}` : `/${tab}`;
}

/** Where tapping an alert goes: the pane on iPad (sidebar stays on Alerts), the detail screen on phones. */
export function alertTargetHref(elephantId: string, wide: boolean): string {
  return wide ? tabHref("alerts", elephantId, true) : `/elephants/${elephantId}`;
}

/**
 * The one-time replace that gives the iPad a selection. Null when nothing
 * needs doing (phone, or already selected), so it cannot loop.
 */
export function defaultSelectionHref(opts: {
  tab: Tab;
  wide: boolean;
  selectedId: string | null | undefined;
  defaultId: string | null;
}): string | null {
  const { tab, wide, selectedId, defaultId } = opts;
  if (!wide || selectedId || !defaultId || !ELEPHANT_ID.test(defaultId)) return null;
  return tab === "elephants" ? `/elephants/${defaultId}` : tabHref(tab, defaultId, true);
}
