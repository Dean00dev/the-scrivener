import { describe, expect, it } from "vitest";

import { MockProvider, providerFromEnvironment } from "../server/provider.ts";

describe("provider boundary", () => {
  it("defaults to mock mode", () => {
    expect(providerFromEnvironment({}).config).toEqual({ provider: "mock", sendsDataToExternalProvider: false });
  });

  it("requires an explicit key and model for Anthropic", () => {
    expect(() => providerFromEnvironment({ MODEL_PROVIDER: "anthropic" })).toThrow();
  });

  it("mock mode emits exact evidence for its extracted date", async () => {
    const result = await new MockProvider().analyse({ letterText: "Office\nReply by 14 August 2026", context: "", images: [] });
    expect(result.possibleDeadlines[0]?.evidenceQuote).toBe("14 August 2026");
  });
});
