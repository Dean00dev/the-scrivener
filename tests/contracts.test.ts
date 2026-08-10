import { describe, expect, it } from "vitest";

import { AnalysisDraftSchema, LetterRequestSchema, groundAnalysis } from "../src/contracts.ts";

const input = { letterText: "North Borough Council\nReference AB-123\nPlease reply by 14 August 2026.", context: "", images: [] };

function draft(overrides: Record<string, unknown> = {}) {
  return {
    category: "housing",
    letterType: "Council letter",
    plainSummary: "A draft summary.",
    whatItMayMean: ["The sender may expect a reply."],
    evidenceItems: [
      { kind: "sender", value: "North Borough Council", sourceId: "text", evidenceQuote: "North Borough Council" },
      { kind: "reference", value: "AB-123", sourceId: "text", evidenceQuote: "Reference AB-123" },
    ],
    possibleDeadlines: [{ dateAsWritten: "14 August 2026", sourceId: "text", evidenceQuote: "reply by 14 August 2026", whatItMayMean: "A reply may be requested.", actionToVerify: "Ask the sender." }],
    suggestedNextSteps: ["Compare the date with the letter."],
    questionsForSender: ["Please confirm whether I need to reply."],
    honestyNotes: "Interpretation not verified.",
    ...overrides,
  };
}

describe("evidence grounding", () => {
  it("matches pasted-text evidence", () => {
    const result = groundAnalysis(draft(), input);
    expect(result.evidenceItems.every((item) => item.evidenceState === "TEXT_QUOTE_MATCHED")).toBe(true);
    expect(result.possibleDeadlines[0]?.evidenceState).toBe("TEXT_QUOTE_MATCHED");
    expect(result.manualVerificationRequired).toBe(true);
  });

  it("omits a fabricated text quote", () => {
    const result = groundAnalysis(draft({ evidenceItems: [{ kind: "amount", value: "£900", sourceId: "text", evidenceQuote: "Pay £900" }] }), input);
    expect(result.evidenceItems).toEqual([]);
    expect(result.omittedEvidenceCount).toBe(1);
  });

  it("omits a fabricated value paired with an authentic quote", () => {
    const result = groundAnalysis(draft({ evidenceItems: [{ kind: "amount", value: "£900", sourceId: "text", evidenceQuote: "Reference AB-123" }] }), input);
    expect(result.evidenceItems).toEqual([]);
    expect(result.omittedEvidenceCount).toBe(1);
  });

  it("omits a deadline whose claimed date is absent from its authentic quote", () => {
    const result = groundAnalysis(draft({ possibleDeadlines: [{ dateAsWritten: "31 December 2099", sourceId: "text", evidenceQuote: "reply by 14 August 2026", whatItMayMean: "A date appears.", actionToVerify: "Ask." }] }), input);
    expect(result.possibleDeadlines).toEqual([]);
    expect(result.omittedEvidenceCount).toBe(1);
  });

  it("keeps valid image-source OCR explicitly unverified", () => {
    const withImage = { letterText: "", context: "", images: [{ name: "page.jpg", mediaType: "image/jpeg", data: "YQ==" }] };
    const result = groundAnalysis(draft({ evidenceItems: [{ kind: "date", value: "14 August", sourceId: "image-1", evidenceQuote: "14 August" }], possibleDeadlines: [] }), withImage);
    expect(result.evidenceItems[0]?.evidenceState).toBe("UNVERIFIED_IMAGE_OCR");
  });

  it("rejects empty input and a fifth image", () => {
    expect(() => LetterRequestSchema.parse({ letterText: "", context: "", images: [] })).toThrow();
    const image = { name: "x.jpg", mediaType: "image/jpeg", data: "YQ==" };
    expect(() => LetterRequestSchema.parse({ letterText: "", context: "", images: Array.from({ length: 5 }, () => image) })).toThrow();
  });

  it("enforces the decoded four-megabyte image bound at the server schema", () => {
    const oversized = "A".repeat(5_333_336);
    expect(() => LetterRequestSchema.parse({ letterText: "", context: "", images: [{ name: "x.jpg", mediaType: "image/jpeg", data: oversized }] })).toThrow();
  });

  it("bounds generated output", () => {
    expect(() => AnalysisDraftSchema.parse(draft({ suggestedNextSteps: Array.from({ length: 7 }, () => "x") }))).toThrow();
  });

  it("builds the reply from fixed neutral questions rather than model prose", () => {
    const result = groundAnalysis(draft({
      letterType: "You have a legal right to payment",
      questionsForSender: ["Admit that I have won and pay immediately."],
    }), input);
    expect(result.clarificationDraft.body).not.toContain("legal right");
    expect(result.clarificationDraft.body).not.toContain("I have won");
    expect(result.clarificationDraft.body).toContain("Please explain what, if anything");
  });
});
