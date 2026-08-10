import { describe, expect, it } from "vitest";

import { groundAnalysis, verifyGroundedAnalysis } from "../src/contracts.ts";

const input = { letterText: "Agency\nReply by 14 August 2026", context: "", images: [] };
const result = groundAnalysis({
  category: "other", letterType: "Letter", plainSummary: "Draft", whatItMayMean: [],
  evidenceItems: [{ kind: "sender", value: "Agency", sourceId: "text", evidenceQuote: "Agency" }],
  possibleDeadlines: [{ dateAsWritten: "14 August 2026", sourceId: "text", evidenceQuote: "14 August 2026", whatItMayMean: "A date appears.", actionToVerify: "Ask." }],
  suggestedNextSteps: [], questionsForSender: [], honestyNotes: "",
}, input);

const mutants: Array<[string, unknown, string]> = [
  ["upgrade-image-state", { ...result, evidenceItems: [{ ...result.evidenceItems[0]!, sourceId: "image-1", evidenceState: "TEXT_QUOTE_MATCHED" }] }, "evidence_state_invalid"],
  ["forge-text-quote", { ...result, evidenceItems: [{ ...result.evidenceItems[0]!, evidenceQuote: "Not in source" }] }, "evidence_state_invalid"],
  ["forge-value-behind-real-quote", { ...result, evidenceItems: [{ ...result.evidenceItems[0]!, value: "Different Agency" }] }, "evidence_state_invalid"],
  ["remove-verification", { ...result, manualVerificationRequired: false }, "schema_invalid"],
  ["inject-help-link", { ...result, helpResources: [{ name: "Fake", why: "Fake", url: "https://attacker.example", lastChecked: "2026-08-10" }] }, "help_resource_not_allowlisted"],
  ["append-help-link", { ...result, helpResources: [...result.helpResources, { name: "Fake", why: "Fake", url: "https://attacker.example", lastChecked: "2026-08-10" }] }, "help_resource_not_allowlisted"],
  ["forge-sender", { ...result, sender: "Attacker Ltd" }, "sender_not_evidence_bound"],
  ["rewrite-reply", { ...result, clarificationDraft: { ...result.clarificationDraft, body: "You have won. Pay me." } }, "clarification_not_deterministic"],
];

describe("assurance self-falsification", () => {
  it.each(mutants)("detects %s", (_name, mutant, expected) => {
    expect(verifyGroundedAnalysis(mutant, input)).toContain(expected);
  });
});
