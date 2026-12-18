import request from "supertest";
import { describe, expect, it } from "vitest";

import { createApp } from "../server/app.ts";
import type { AnalysisProvider } from "../server/provider.ts";
import type { AnalysisDraft, LetterRequest } from "../src/contracts.ts";

class StubProvider implements AnalysisProvider {
  readonly config = { provider: "mock", sendsDataToExternalProvider: false } as const;
  constructor(private readonly fail = false) {}
  async analyse(_input: LetterRequest): Promise<AnalysisDraft> {
    if (this.fail) throw new Error("private provider detail");
    return {
      category: "benefits", letterType: "Decision letter", plainSummary: "Draft summary", whatItMayMean: [],
      evidenceItems: [{ kind: "sender", value: "DWP", sourceId: "text", evidenceQuote: "DWP" }],
      possibleDeadlines: [], suggestedNextSteps: [], questionsForSender: [], honestyNotes: "",
    };
  }
}

class InvalidProvider implements AnalysisProvider {
  readonly config = { provider: "mock", sendsDataToExternalProvider: false } as const;
  async analyse(_input: LetterRequest): Promise<AnalysisDraft> {
    return { plainSummary: "incomplete" } as AnalysisDraft;
  }
}

describe("analysis API", () => {
  it("counts malformed JSON against the API request budget", async () => {
    const response = await request(createApp(new StubProvider()))
      .post("/api/analyse")
      .set("Content-Type", "application/json")
      .send("{");
    expect(response.status).toBe(400);
    expect(response.headers.ratelimit).toBeDefined();
  });

  it("discloses provider routing", async () => {
    const response = await request(createApp(new StubProvider(), { rateLimitEnabled: false })).get("/api/config");
    expect(response.body).toEqual({ provider: "mock", sendsDataToExternalProvider: false });
  });

  it("rejects an empty request", async () => {
    const response = await request(createApp(new StubProvider(), { rateLimitEnabled: false })).post("/api/analyse").send({ letterText: "", context: "", images: [] });
    expect(response.status).toBe(400);
  });

  it("returns a grounded analysis", async () => {
    const response = await request(createApp(new StubProvider(), { rateLimitEnabled: false })).post("/api/analyse").send({ letterText: "DWP\nA decision", context: "", images: [] });
    expect(response.status).toBe(200);
    expect(response.body.sender).toBe("DWP");
    expect(response.body.manualVerificationRequired).toBe(true);
    expect(response.headers["content-security-policy"]).toContain("default-src 'self'");
  });

  it("does not expose provider failure details", async () => {
    const response = await request(createApp(new StubProvider(true), { rateLimitEnabled: false })).post("/api/analyse").send({ letterText: "DWP", context: "", images: [] });
    expect(response.status).toBe(502);
    expect(JSON.stringify(response.body)).not.toContain("private provider detail");
  });

  it("rejects invalid JSON without reflecting its contents", async () => {
    const response = await request(createApp(new StubProvider(), { rateLimitEnabled: false }))
      .post("/api/analyse")
      .set("Content-Type", "application/json")
      .send('{"letterText":"private marker"');
    expect(response.status).toBe(400);
    expect(JSON.stringify(response.body)).not.toContain("private marker");
  });

  it("rejects a structurally invalid provider result", async () => {
    const response = await request(createApp(new InvalidProvider(), { rateLimitEnabled: false }))
      .post("/api/analyse")
      .send({ letterText: "DWP", context: "", images: [] });
    expect(response.status).toBe(502);
  });
});
