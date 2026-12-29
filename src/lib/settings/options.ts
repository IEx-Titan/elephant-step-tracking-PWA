// Pure helpers for the Settings screen: threshold options, labels, merging.
// No React, no I/O.

import type { RuleSettings } from "@/lib/domain/types";
import type { DemoTime, Language, QuietHours, Settings } from "@/lib/api/types";

export type RuleKey = keyof RuleSettings;

export const RULE_KEYS: readonly RuleKey[] = ["noMovement", "belowBaseline", "collarOffline"];

export const RULE_TITLE: Record<RuleKey, string> = {
  noMovement: "No movement",
  belowBaseline: "Below baseline",
  collarOffline: "Collar offline",
};

export const RULE_DESCRIPTION: Record<RuleKey, string> = {
  noMovement:
    "Alert when a collar records no steps for this long. Steps are estimated from GPS, which only sees moves of about 25 m or more, so a sleeping or tethered elephant also counts as not moving.",
  belowBaseline:
    "Alert when steps so far today fall this far below the collar’s own 7-day average for the same time of day. Needs a week of data per collar.",
  collarOffline: "Alert when a collar has not synced for this long.",
};

/** The numeric field each rule's threshold is stored in. */
export const RULE_FIELD: Record<RuleKey, "hours" | "pct"> = {
  noMovement: "hours",
  belowBaseline: "pct",
  collarOffline: "hours",
};

export const THRESHOLD_OPTIONS: Record<RuleKey, readonly number[]> = {
  noMovement: [1, 2, 3, 4, 6],
  belowBaseline: [30, 40, 50, 60],
  collarOffline: [2, 3, 4, 6, 12],
};

export function thresholdLabel(rule: RuleKey, n: number): string {
  return rule === "belowBaseline" ? `${n}% below average` : `after ${n} h`;
}

/** Option label inside the threshold sheet ("After 2 h"). */
export function thresholdOptionLabel(rule: RuleKey, n: number): string {
  const s = thresholdLabel(rule, n);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function thresholdValue(rules: RuleSettings, rule: RuleKey): number {
  const r = rules[rule];
  return "pct" in r ? r.pct : r.hours;
}

/** Value shown on a rule row: the threshold, or "Off". */
export function ruleValueLabel(rules: RuleSettings, rule: RuleKey): string {
  return rules[rule].enabled ? thresholdLabel(rule, thresholdValue(rules, rule)) : "Off";
}

export const QUIET_HOURS_OPTIONS: readonly QuietHours[] = ["off", "22:00-06:00", "23:00-05:00"];

export function quietHoursLabel(q: QuietHours): string {
  return q === "off" ? "Off" : q.replace("-", "–");
}

export const LANGUAGE_OPTIONS: readonly { value: Language; label: string; detail?: string }[] = [
  { value: "en", label: "English" },
  { value: "th", label: "ไทย", detail: "Placeholder, not translated yet" },
];

export function languageLabel(l: Language): string {
  return l === "th" ? "ไทย" : "English";
}

export const DEMO_TIME_OPTIONS: readonly { value: DemoTime; label: string; detail: string }[] = [
  { value: "14:02", label: "14:02 (demo)", detail: "Shows the sample scenarios" },
  { value: "live", label: "Live", detail: "Follows the real time in Thailand" },
];

export function demoTimeLabel(d: DemoTime): string {
  return d === "live" ? "Live" : `${d} (demo)`;
}

export function pushValueLabel(): string {
  return "Not available yet";
}

export type SettingsPatch = {
  campId?: string;
  rules?: {
    [K in RuleKey]?: Partial<RuleSettings[K]>;
  };
  notifications?: Partial<Settings["notifications"]>;
  language?: Language;
  demoTime?: DemoTime;
};

/** Apply a patch over settings without mutating either (optimistic updates). */
export function mergeSettingsPatch(base: Settings, patch: SettingsPatch): Settings {
  const rules = { ...base.rules };
  for (const k of RULE_KEYS) {
    const p = patch.rules?.[k];
    if (p) (rules as Record<RuleKey, object>)[k] = { ...base.rules[k], ...p };
  }
  return {
    ...base,
    campId: patch.campId ?? base.campId,
    language: patch.language ?? base.language,
    demoTime: patch.demoTime ?? base.demoTime,
    rules,
    notifications: { ...base.notifications, ...patch.notifications },
  };
}
