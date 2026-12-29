import { describe, expect, it } from "vitest";
import { STRIDE_METRES, estimateSteps } from "./steps";

describe("estimateSteps (placeholder: distance / stride)", () => {
  it("is one step per stride, in whole steps", () => {
    expect(estimateSteps(0)).toBe(0);
    expect(estimateSteps(STRIDE_METRES)).toBe(1);
    expect(estimateSteps(900)).toBe(500);
    expect(estimateSteps(1000)).toBe(556);
  });
});
