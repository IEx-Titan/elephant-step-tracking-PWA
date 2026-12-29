import { describe, expect, it } from "vitest";
import { checkTelemetryKey } from "./auth";

describe("checkTelemetryKey", () => {
  it("accepts the right key only", () => {
    expect(checkTelemetryKey("Bearer s3cret", "s3cret", true)).toEqual({ ok: true });
    expect(checkTelemetryKey("bearer s3cret", "s3cret", true)).toEqual({ ok: true });
    for (const h of [null, "", "s3cret", "Bearer", "Bearer nope", "Basic s3cret"]) {
      expect(checkTelemetryKey(h, "s3cret", true)).toMatchObject({ ok: false, status: 401 });
    }
  });
  it("refuses writes on a deployment without a key, but allows local development", () => {
    expect(checkTelemetryKey(null, undefined, true)).toMatchObject({ ok: false, status: 503 });
    expect(checkTelemetryKey(null, "", true)).toMatchObject({ ok: false, status: 503 });
    expect(checkTelemetryKey(null, undefined, false)).toEqual({ ok: true });
  });
});
