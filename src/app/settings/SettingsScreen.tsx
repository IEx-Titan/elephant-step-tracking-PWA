"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { CampPicker } from "@/components/CampPicker";
import { OptionSheet } from "@/components/OptionSheet";
import { Sheet } from "@/components/Sheet";
import { SettingsGroup, SettingsRow } from "@/components/SettingsRow";
import { ErrorState, LoadingRows, StaleBanner } from "@/components/StateViews";
import { useToast } from "@/components/Toast";
import type { Camp } from "@/lib/domain";
import type { Settings } from "@/lib/api/types";
import { apiSend, useApi } from "@/lib/client";
import {
  DEMO_TIME_OPTIONS,
  LANGUAGE_OPTIONS,
  QUIET_HOURS_OPTIONS,
  RULE_DESCRIPTION,
  RULE_FIELD,
  RULE_KEYS,
  RULE_TITLE,
  THRESHOLD_OPTIONS,
  demoTimeLabel,
  languageLabel,
  mergeSettingsPatch,
  pushValueLabel,
  quietHoursLabel,
  ruleValueLabel,
  thresholdOptionLabel,
  thresholdValue,
  type RuleKey,
  type SettingsPatch,
} from "@/lib/settings/options";

type SheetKind = "camp" | RuleKey | "quiet" | "language" | "demo" | "about" | null;

export function SettingsScreen({ sampleData }: { sampleData: boolean }) {
  const toast = useToast();
  const settingsApi = useApi<Settings>("/api/settings");
  const camps = useApi<Camp[]>("/api/camps");
  const [sheet, setSheet] = useState<SheetKind>(null);
  // Optimistic overlay: pending patches shown until the server answers.
  const [overlay, setOverlay] = useState<SettingsPatch[]>([]);
  const nextId = useRef(0);
  const pending = useRef(new Map<number, SettingsPatch>());

  const base = settingsApi.data;
  const settings = base ? overlay.reduce(mergeSettingsPatch, base) : undefined;

  // Saves run one at a time, in tap order. Concurrent PUTs raced each other and
  // each completion refreshed/cleared the overlay, so the toggle replayed
  // intermediate states. Now the overlay (and the refresh) only settle once the
  // whole queue has drained, so the UI flips exactly once per tap.
  const queue = useRef<Promise<void>>(Promise.resolve());
  const failed = useRef(false);

  const save = (patch: SettingsPatch) => {
    const id = nextId.current++;
    pending.current.set(id, patch);
    setOverlay([...pending.current.values()]);
    queue.current = queue.current.then(async () => {
      try {
        await apiSend<Settings>("PUT", "/api/settings", patch);
      } catch {
        failed.current = true;
        pending.current.delete(id);
        setOverlay([...pending.current.values()]);
      }
      if (nextId.current - 1 !== id) return; // newer taps still queued
      try {
        await settingsApi.refresh();
      } catch {
        // keep showing the last data
      }
      pending.current.clear();
      setOverlay([]);
    }).then(() => {
      if (failed.current && pending.current.size === 0) {
        failed.current = false;
        toast("Could not save. Change undone.");
      }
    });
    return queue.current;
  };

  if (!settings) {
    return (
      <>
        <h1 className="mb-3 text-[28px] font-bold leading-tight">Settings</h1>
        {settingsApi.error ? (
          <ErrorState message="Could not load settings." onRetry={() => void settingsApi.refresh()} />
        ) : (
          <LoadingRows rows={6} />
        )}
      </>
    );
  }

  const close = () => setSheet(null);
  const campName = camps.data?.find((c) => c.id === settings.campId)?.name ?? "—";
  const rule = sheet && (RULE_KEYS as readonly string[]).includes(sheet) ? (sheet as RuleKey) : null;

  return (
    <>
      <h1 className="mb-3 text-[28px] font-bold leading-tight">Settings</h1>
      {settingsApi.stale && (
        <div className="mb-3">
          <StaleBanner updatedAt={settingsApi.updatedAt} />
        </div>
      )}

      <SettingsGroup title="Camp">
        <SettingsRow label="Camp" value={campName} onPress={() => setSheet("camp")} />
      </SettingsGroup>

      <SettingsGroup
        title="Alert rules"
        note="Draft thresholds to be confirmed."
      >
        {RULE_KEYS.map((k) => (
          <SettingsRow
            key={k}
            variant="toggle"
            label={RULE_TITLE[k]}
            value={ruleValueLabel(settings.rules, k)}
            checked={settings.rules[k].enabled}
            onToggle={(enabled) => void save({ rules: { [k]: { enabled } } })}
            onPress={() => setSheet(k)}
          />
        ))}
      </SettingsGroup>

      <SettingsGroup title="Notifications">
        <SettingsRow
          variant="toggle"
          label="Push notifications"
          value={pushValueLabel()}
          checked={settings.notifications.push}
          onToggle={(push) => void save({ notifications: { push } })}
        />
        <SettingsRow
          label="Quiet hours"
          value={quietHoursLabel(settings.notifications.quietHours)}
          onPress={() => setSheet("quiet")}
        />
      </SettingsGroup>

      {sampleData && (
        <SettingsGroup
          title="Data"
          note="Demo time pins the clock so the sample scenarios (low activity, offline collar, new collar) show up. Live follows the real time in Thailand."
        >
          <SettingsRow label="Demo time" value={demoTimeLabel(settings.demoTime)} onPress={() => setSheet("demo")} />
        </SettingsGroup>
      )}

      <SettingsGroup title="General">
        <SettingsRow label="Language" value={languageLabel(settings.language)} onPress={() => setSheet("language")} />
        <Link href="/install" className="flex min-h-12 items-center justify-between px-3.5 py-2 text-[15px]">
          <span>Install on Home Screen</span>
          <span aria-hidden className="text-lg text-line-strong">›</span>
        </Link>
        <SettingsRow label="About this app" onPress={() => setSheet("about")} />
      </SettingsGroup>

      <p className="px-1 text-[13px] leading-snug text-muted">
        Push alerts on iPhone and iPad only work after the app is added to the Home Screen (iOS 16.4 or later).
      </p>

      <CampPicker open={sheet === "camp"} onClose={close} currentId={settings.campId} />

      {rule && (
        <OptionSheet
          open
          onClose={close}
          title={RULE_TITLE[rule]}
          description={RULE_DESCRIPTION[rule]}
          options={THRESHOLD_OPTIONS[rule].map((n) => ({ value: String(n), label: thresholdOptionLabel(rule, n) }))}
          value={String(thresholdValue(settings.rules, rule))}
          onSelect={(v) => {
            close();
            void save({ rules: { [rule]: { [RULE_FIELD[rule]]: Number(v) } } });
          }}
        />
      )}

      <OptionSheet
        open={sheet === "quiet"}
        onClose={close}
        title="Quiet hours"
        description="Pauses push notifications. Alerts still appear in the app."
        options={QUIET_HOURS_OPTIONS.map((q) => ({ value: q, label: quietHoursLabel(q) }))}
        value={settings.notifications.quietHours}
        onSelect={(quietHours) => {
          close();
          void save({ notifications: { quietHours } });
        }}
      />

      <OptionSheet
        open={sheet === "language"}
        onClose={close}
        title="Language"
        options={LANGUAGE_OPTIONS}
        value={settings.language}
        onSelect={(language) => {
          close();
          void save({ language });
        }}
      />

      <OptionSheet
        open={sheet === "demo"}
        onClose={close}
        title="Demo time"
        options={DEMO_TIME_OPTIONS}
        value={settings.demoTime}
        onSelect={(demoTime) => {
          close();
          void save({ demoTime });
        }}
      />

      <Sheet open={sheet === "about"} onClose={close} title="About this app">
        <dl className="text-[15px]">
          {[
            ["Data", sampleData ? "Sample data, generated by the app" : "GPS from the collars"],
            ["Shows", sampleData ? "Step counts" : "Step counts, estimated from GPS"],
            ["Not wired yet", "Push delivery, alert history, sign-in, Thai strings"],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3 border-b border-line py-2.5">
              <dt className="text-muted">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
      </Sheet>
    </>
  );
}
