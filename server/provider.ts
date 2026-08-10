import Anthropic from "@anthropic-ai/sdk";

import {
  AnalysisDraftSchema,
  type AnalysisDraft,
  type LetterRequest,
  type ProviderConfig,
} from "../src/contracts.js";
import { ANALYSIS_SYSTEM, textPayload } from "./prompts.js";

export interface AnalysisProvider {
  readonly config: ProviderConfig;
  analyse(input: LetterRequest): Promise<AnalysisDraft>;
}

function extractJson(text: string): unknown {
  const clean = text.replace(/```(?:json)?|```/gi, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("Provider response contained no JSON object.");
  return JSON.parse(clean.slice(start, end + 1));
}

function categoryFor(text: string): AnalysisDraft["category"] {
  const lower = text.toLocaleLowerCase("en-GB");
  if (/\b(pip|dla|universal credit|benefit|dwp)\b/.test(lower)) return "benefits";
  if (/\b(tenant|rent|landlord|eviction|housing)\b/.test(lower)) return "housing";
  if (/\b(debt|creditor|arrears|repayment)\b/.test(lower)) return "debt";
  if (/\b(nhs|hospital|clinic|patient)\b/.test(lower)) return "nhs";
  if (/\b(school|college|education|send)\b/.test(lower)) return "education";
  return "other";
}

export class MockProvider implements AnalysisProvider {
  readonly config = { provider: "mock", sendsDataToExternalProvider: false } as const;

  async analyse(input: LetterRequest): Promise<AnalysisDraft> {
    const lines = input.letterText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const first = lines[0] ?? "Uploaded letter image";
    const dateMatch = input.letterText.match(/\b(?:\d{1,2}\s+[A-Za-z]+\s+\d{4}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/);
    const evidenceItems: AnalysisDraft["evidenceItems"] = input.letterText
      ? [{ kind: "sender", value: first.slice(0, 200), sourceId: "text", evidenceQuote: first.slice(0, 200) }]
      : [];
    if (dateMatch) evidenceItems.push({ kind: "date", value: dateMatch[0], sourceId: "text", evidenceQuote: dateMatch[0] });
    return AnalysisDraftSchema.parse({
      category: categoryFor(input.letterText),
      letterType: "Official letter — mock-mode description",
      plainSummary: input.letterText
        ? "Mock mode found pasted text. It does not interpret the letter; inspect the evidence below."
        : "Mock mode cannot read uploaded images. Enable a reviewed provider or paste the text.",
      whatItMayMean: ["This deterministic demo shows the evidence and review workflow only."],
      evidenceItems,
      possibleDeadlines: dateMatch ? [{ dateAsWritten: dateMatch[0], sourceId: "text", evidenceQuote: dateMatch[0], whatItMayMean: "A date appears in the letter.", actionToVerify: "Check the surrounding sentence and confirm with the sender whether action is required." }] : [],
      suggestedNextSteps: ["Compare every extracted item with the original letter."],
      questionsForSender: ["Please explain what action, if any, you need me to take and by what date."],
      honestyNotes: input.images.length > 0 ? "Mock mode did not read the supplied images." : "Mock mode did not make a legal interpretation.",
    });
  }
}

export class AnthropicProvider implements AnalysisProvider {
  readonly config = { provider: "anthropic", sendsDataToExternalProvider: true } as const;
  private readonly client: Anthropic;

  constructor(apiKey: string, private readonly model: string) {
    this.client = new Anthropic({ apiKey });
  }

  async analyse(input: LetterRequest): Promise<AnalysisDraft> {
    const content: Anthropic.MessageCreateParams["messages"][number]["content"] = [];
    for (const image of input.images) {
      content.push({ type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data } });
    }
    content.push({ type: "text", text: textPayload(input.letterText, input.context) });
    const message = await this.client.messages.create({
      model: this.model,
      max_tokens: 3_000,
      system: ANALYSIS_SYSTEM,
      messages: [{ role: "user", content }],
    });
    const text = message.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
    if (!text.trim()) throw new Error("Provider returned an empty response.");
    return AnalysisDraftSchema.parse(extractJson(text));
  }
}

export function providerFromEnvironment(environment: NodeJS.ProcessEnv): AnalysisProvider {
  const provider = environment.MODEL_PROVIDER ?? "mock";
  if (provider === "mock") return new MockProvider();
  if (provider !== "anthropic") throw new Error("MODEL_PROVIDER must be 'mock' or 'anthropic'.");
  if (!environment.ANTHROPIC_API_KEY || !environment.ANTHROPIC_MODEL) {
    throw new Error("Anthropic mode requires ANTHROPIC_API_KEY and ANTHROPIC_MODEL.");
  }
  return new AnthropicProvider(environment.ANTHROPIC_API_KEY, environment.ANTHROPIC_MODEL);
}
