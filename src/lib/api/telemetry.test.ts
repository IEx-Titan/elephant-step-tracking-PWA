import { describe, expect, it } from "vitest";
import { MAX_BATCH_SIZE, parseTelemetryBatch } from "./telemetry";

describe("parseTelemetryBatch", () => {
  it("parses a batch with ISO 8601 and Unix timestamps", () => {
    const res = parseTelemetryBatch({
      data: [
        { id: 1, lat: 18.3592, lon: 99.2485, time: "2026-12-25T02:30:00Z" },
        { id: 2, lat: 18.36, lon: 99.25, time: "2026-12-25T09:30:00+07:00" },
        { id: 3, lat: -12.5, lon: -77.0, time: 1766629800 },
        { id: 4, lat: 0, lon: 0, time: 1766629800000 },
      ],
    });
    expect(res).toEqual({
      ok: true,
      data: [
        { id: 1, lat: 18.3592, lon: 99.2485, time: "2026-12-25T02:30:00.000Z" },
        { id: 2, lat: 18.36, lon: 99.25, time: "2026-12-25T02:30:00.000Z" },
        { id: 3, lat: -12.5, lon: -77.0, time: "2025-12-25T02:30:00.000Z" },
        { id: 4, lat: 0, lon: 0, time: "2025-12-25T02:30:00.000Z" },
      ],
    });
  });

  it("accepts an empty data array", () => {
    expect(parseTelemetryBatch({ data: [] })).toEqual({ ok: true, data: [] });
  });

  it("rejects non-object bodies, missing data, and unknown top-level keys", () => {
    expect(parseTelemetryBatch(null).ok).toBe(false);
    expect(parseTelemetryBatch([]).ok).toBe(false);
    expect(parseTelemetryBatch({}).ok).toBe(false);
    expect(parseTelemetryBatch({ data: "not-array" }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [], extra: 1 }).ok).toBe(false);
  });

  it("rejects invalid item fields and unknown item keys", () => {
    const base = { id: 1, lat: 18.35, lon: 99.24, time: "2026-12-25T02:30:00Z" };
    expect(parseTelemetryBatch({ data: [null] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, extra: true }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, id: 1.5 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, id: -1 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, id: "1" }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, lat: 91 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, lat: -91 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, lat: Number.NaN }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, lon: 181 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, lon: -181 }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, time: "not-a-date" }] }).ok).toBe(false);
    expect(parseTelemetryBatch({ data: [{ ...base, time: "2026-12-25T02:30:00" }] }).ok).toBe(
      false,
    );
    expect(parseTelemetryBatch({ data: [{ ...base, time: -10 }] }).ok).toBe(false);
  });

  it("rejects batches larger than MAX_BATCH_SIZE", () => {
    const data = Array.from({ length: MAX_BATCH_SIZE + 1 }, () => ({
      id: 1,
      lat: 18.35,
      lon: 99.24,
      time: 1766629800,
    }));
    expect(parseTelemetryBatch({ data }).ok).toBe(false);
  });
});
