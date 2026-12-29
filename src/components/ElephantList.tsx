"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { HerdResponse, Settings } from "@/lib/api/types";
import { useApi } from "@/lib/client";
import { readListState, writeListState } from "@/lib/herd/listState";
import { ago, SORT_LABEL, visibleHerd, type HerdFilter, type HerdSort } from "@/lib/herd/view";
import { CampPicker } from "./CampPicker";
import { ElephantRow } from "./ElephantRow";
import { FilterChips } from "./FilterChips";
import { OptionSheet } from "./OptionSheet";
import { EmptyState, ErrorState, LoadingRows, StaleBanner } from "./StateViews";

const SORTS = (Object.keys(SORT_LABEL) as HerdSort[]).map((value) => ({
  value,
  label: SORT_LABEL[value][0].toUpperCase() + SORT_LABEL[value].slice(1),
}));

export function ElephantList({ selectedId }: { selectedId?: string }) {
  const Title = selectedId ? "h2" : "h1";
  const settings = useApi<Settings>("/api/settings");
  const campId = settings.data?.campId ?? null;
  const herd = useApi<HerdResponse>(campId ? `/api/camps/${encodeURIComponent(campId)}/herd` : null);

  const [query, setQueryState] = useState(() => readListState().query);
  const [filter, setFilterState] = useState<HerdFilter>(() => readListState().filter);
  const [sort, setSortState] = useState<HerdSort>(() => readListState().sort);
  const rootRef = useRef<HTMLDivElement>(null);
  const restored = useRef(false);

  const setQuery = (v: string) => {
    setQueryState(v);
    writeListState({ query: v });
  };
  const setFilter = (v: HerdFilter) => {
    setFilterState(v);
    writeListState({ filter: v });
  };
  const setSort = (v: HerdSort) => {
    setSortState(v);
    writeListState({ sort: v });
  };

  // The scroll container is the list's parent (SplitLayout).
  const hasRows = !!herd.data;
  useLayoutEffect(() => {
    const el = rootRef.current?.parentElement;
    if (!el || !hasRows || restored.current) return;
    restored.current = true;
    el.scrollTop = readListState().scrollTop;
  }, [hasRows]);
  useEffect(() => {
    const el = rootRef.current?.parentElement;
    if (!el) return;
    const onScroll = () => {
      if (restored.current && el.clientHeight > 0) writeListState({ scrollTop: el.scrollTop });
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);
  const [campOpen, setCampOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const data = herd.data;
  const retry = () => {
    void settings.refresh();
    void herd.refresh();
  };

  let body: React.ReactNode;
  if (!data) {
    const err = settings.error ?? herd.error;
    body = err && !settings.loading && !herd.loading ? (
      <ErrorState message="Could not load the herd." onRetry={retry} />
    ) : (
      <LoadingRows />
    );
  } else {
    const rows = visibleHerd(data.rows, { filter, query, sort });
    const q = query.trim();
    if (rows.length > 0) {
      body = (
        <ul className="flex flex-col gap-2.5">
          {rows.map((r) => (
            <li key={r.id}>
              <ElephantRow row={r} selected={r.id === selectedId} />
            </li>
          ))}
        </ul>
      );
    } else if (data.counts.all === 0) {
      body = (
        <EmptyState title="No collars in this camp yet">An elephant shows up here once its collar sends data.</EmptyState>
      );
    } else if (q) {
      body = (
        <EmptyState title={`No match for “${q}”`}>Try a name, tag or collar number.</EmptyState>
      );
    } else {
      body = <EmptyState title="Nothing here">No elephants match this filter right now.</EmptyState>;
    }
  }

  const updatedMin =
    data && data.updatedAt
      ? Math.max(0, (Date.parse(data.now) - Date.parse(data.updatedAt)) / 60_000)
      : null;

  return (
    <div ref={rootRef}>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setCampOpen(true)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line-strong bg-bg px-3.5 text-[13px] font-semibold text-dark"
        >
          {data?.camp.name ?? "Camp"}
          <span aria-hidden>▾</span>
        </button>
        <span className="flex items-center gap-2 text-xs text-muted">
          {data?.demo && (
            <span className="rounded border border-line px-1.5 py-0.5 text-[10px] font-semibold">
              Sample data
            </span>
          )}
          Updated {updatedMin === null ? "—" : ago(updatedMin)}
        </span>
      </div>

      <Title className="mb-3 text-[28px] font-bold leading-tight">Elephants</Title>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or tag"
        aria-label="Search elephants"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        enterKeyHint="search"
        className="mb-3 h-11 w-full rounded-xl border border-line-strong bg-surface-alt px-3.5 text-base outline-none focus:border-dark"
      />

      {data && (
        <>
          <FilterChips counts={data.counts} value={filter} onChange={setFilter} />
          <button
            type="button"
            onClick={() => setSortOpen(true)}
            className="my-1 inline-flex min-h-11 items-center gap-1 text-[13px] text-muted"
          >
            Sorted by {SORT_LABEL[sort]}
            <span aria-hidden>▾</span>
          </button>
        </>
      )}

      {data && herd.stale && (
        <div className="mb-2.5">
          <StaleBanner updatedAt={herd.updatedAt} />
        </div>
      )}

      {body}

      <CampPicker open={campOpen} onClose={() => setCampOpen(false)} currentId={campId} />
      <OptionSheet
        open={sortOpen}
        onClose={() => setSortOpen(false)}
        title="Sort by"
        options={SORTS}
        value={sort}
        onSelect={(v) => {
          setSort(v);
          setSortOpen(false);
        }}
      />
    </div>
  );
}
