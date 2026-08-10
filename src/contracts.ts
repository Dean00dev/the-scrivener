import { z } from "zod";

export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 4_000_000;
const MAX_BASE64_LENGTH = 5_400_000;

function decodedBase64Bytes(value: string): number {
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  return Math.floor((value.length * 3) / 4) - padding;
}

export const CategorySchema = z.enum(["benefits", "housing", "debt", "nhs", "education", "other"]);
export const SourceIdSchema = z.union([z.literal("text"), z.string().regex(/^image-[1-4]$/)]);

export const ImageInputSchema = z.object({
  name: z.string().trim().min(1).max(200),
  mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  data: z.string().regex(/^[A-Za-z0-9+/]+={0,2}$/).max(MAX_BASE64_LENGTH),
});

export const LetterRequestSchema = z
  .object({
    letterText: z.string().trim().max(30_000),
    context: z.string().trim().max(2_000),
    images: z.array(ImageInputSchema).max(MAX_IMAGES),
  })
  .superRefine((value, context) => {
    if (!value.letterText && value.images.length === 0) {
      context.addIssue({ code: "custom", path: ["letterText"], message: "Letter text or an image is required." });
    }
    const encodedLength = value.images.reduce((total, image) => total + image.data.length, 0);
    if (encodedLength > MAX_BASE64_LENGTH * 3) {
      context.addIssue({ code: "custom", path: ["images"], message: "Combined images are too large." });
    }
    value.images.forEach((image, index) => {
      if (decodedBase64Bytes(image.data) > MAX_IMAGE_BYTES) {
        context.addIssue({ code: "custom", path: ["images", index, "data"], message: "Each image must be 4 MB or smaller." });
      }
    });
  });

export const EvidenceItemDraftSchema = z.object({
  kind: z.enum(["sender", "date", "amount", "reference", "decision", "other"]),
  value: z.string().trim().min(1).max(500),
  sourceId: SourceIdSchema,
  evidenceQuote: z.string().trim().min(1).max(800),
});

export const PossibleDeadlineDraftSchema = z.object({
  dateAsWritten: z.string().trim().min(1).max(120),
  sourceId: SourceIdSchema,
  evidenceQuote: z.string().trim().min(1).max(800),
  whatItMayMean: z.string().trim().min(1).max(600),
  actionToVerify: z.string().trim().min(1).max(600),
});

export const AnalysisDraftSchema = z.object({
  category: CategorySchema,
  letterType: z.string().trim().min(1).max(200),
  plainSummary: z.string().trim().min(1).max(1_500),
  whatItMayMean: z.array(z.string().trim().min(1).max(600)).max(6),
  evidenceItems: z.array(EvidenceItemDraftSchema).max(20),
  possibleDeadlines: z.array(PossibleDeadlineDraftSchema).max(8),
  suggestedNextSteps: z.array(z.string().trim().min(1).max(600)).max(6),
  questionsForSender: z.array(z.string().trim().min(1).max(500)).max(5),
  honestyNotes: z.string().trim().max(1_000),
});

export const EvidenceStateSchema = z.enum(["TEXT_QUOTE_MATCHED", "UNVERIFIED_IMAGE_OCR"]);
export const EvidenceItemSchema = EvidenceItemDraftSchema.extend({ evidenceState: EvidenceStateSchema });
export const PossibleDeadlineSchema = PossibleDeadlineDraftSchema.extend({ evidenceState: EvidenceStateSchema });

export const HelpResourceSchema = z.object({
  name: z.string(),
  why: z.string(),
  url: z.string().url(),
  lastChecked: z.string(),
});

export const ClarificationDraftSchema = z.object({
  to: z.string(),
  subject: z.string(),
  body: z.string(),
});

export const GroundedAnalysisSchema = z.object({
  category: CategorySchema,
  letterType: z.string(),
  sender: z.string(),
  plainSummary: z.string(),
  whatItMayMean: z.array(z.string()),
  evidenceItems: z.array(EvidenceItemSchema),
  possibleDeadlines: z.array(PossibleDeadlineSchema),
  suggestedNextSteps: z.array(z.string()),
  questionsForSender: z.array(z.string()),
  honestyNotes: z.string(),
  omittedEvidenceCount: z.number().int().nonnegative(),
  manualVerificationRequired: z.literal(true),
  clarificationDraft: ClarificationDraftSchema,
  helpResources: z.array(HelpResourceSchema),
});

export const ProviderConfigSchema = z.object({
  provider: z.enum(["mock", "anthropic"]),
  sendsDataToExternalProvider: z.boolean(),
});

export type Category = z.infer<typeof CategorySchema>;
export type ImageInput = z.infer<typeof ImageInputSchema>;
export type LetterRequest = z.infer<typeof LetterRequestSchema>;
export type AnalysisDraft = z.infer<typeof AnalysisDraftSchema>;
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;
export type PossibleDeadline = z.infer<typeof PossibleDeadlineSchema>;
export type GroundedAnalysis = z.infer<typeof GroundedAnalysisSchema>;
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

function normalise(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLocaleLowerCase("en-GB");
}

function evidenceState(
  sourceId: z.infer<typeof SourceIdSchema>,
  quote: string,
  claimedValue: string,
  input: LetterRequest,
): z.infer<typeof EvidenceStateSchema> | null {
  const normalisedQuote = normalise(quote);
  const normalisedValue = normalise(claimedValue);
  if (!normalisedQuote.includes(normalisedValue)) return null;
  if (sourceId === "text") {
    return normalise(input.letterText).includes(normalisedQuote) ? "TEXT_QUOTE_MATCHED" : null;
  }
  const index = Number(sourceId.split("-")[1]) - 1;
  return input.images[index] ? "UNVERIFIED_IMAGE_OCR" : null;
}

export const HELP_RESOURCES: Record<Category, z.infer<typeof HelpResourceSchema>[]> = {
  benefits: [{ name: "Citizens Advice — benefits", why: "Independent information about benefits decisions and challenges.", url: "https://www.citizensadvice.org.uk/benefits/", lastChecked: "2026-08-10" }],
  housing: [{ name: "Shelter England", why: "Specialist housing information and help.", url: "https://england.shelter.org.uk/get_help", lastChecked: "2026-08-10" }],
  debt: [{ name: "StepChange", why: "Free debt information and support.", url: "https://www.stepchange.org/", lastChecked: "2026-08-10" }],
  nhs: [{ name: "NHS PALS information", why: "Information about support with NHS questions and concerns.", url: "https://www.nhs.uk/nhs-services/hospitals/what-is-pals-patient-advice-and-liaison-service/", lastChecked: "2026-08-10" }],
  education: [{ name: "Citizens Advice", why: "Independent help finding the right route for an official problem.", url: "https://www.citizensadvice.org.uk/", lastChecked: "2026-08-10" }],
  other: [{ name: "Citizens Advice", why: "Independent help identifying practical next steps.", url: "https://www.citizensadvice.org.uk/", lastChecked: "2026-08-10" }],
};

function clarificationDraft(evidence: EvidenceItem[]): z.infer<typeof ClarificationDraftSchema> {
  const sender = evidence.find((item) => item.kind === "sender")?.value ?? "[organisation]";
  const reference = evidence.find((item) => item.kind === "reference")?.value;
  const questions = [
    "- Please explain what, if anything, you need me to do next.",
    "- Please confirm any date you expect me to act by and where that date appears.",
    "- Please tell me who I should contact if I need further help.",
  ].join("\n");
  return {
    to: sender,
    subject: reference ? `Request for clarification — ${reference}` : "Request for clarification about your letter",
    body: `Dear ${sender},\n\nI am writing to ask for clarification about your letter.\n\nPlease answer the following in writing:\n${questions}\n\nI will review your response before deciding what to do next.\n\nYours faithfully,\n[Your name]`,
  };
}

export function groundAnalysis(draftValue: unknown, inputValue: unknown): GroundedAnalysis {
  const input = LetterRequestSchema.parse(inputValue);
  const draft = AnalysisDraftSchema.parse(draftValue);
  let omittedEvidenceCount = 0;

  const evidenceItems: EvidenceItem[] = [];
  for (const item of draft.evidenceItems) {
    const state = evidenceState(item.sourceId, item.evidenceQuote, item.value, input);
    if (!state) { omittedEvidenceCount += 1; continue; }
    evidenceItems.push({ ...item, evidenceState: state });
  }

  const possibleDeadlines: PossibleDeadline[] = [];
  for (const item of draft.possibleDeadlines) {
    const state = evidenceState(item.sourceId, item.evidenceQuote, item.dateAsWritten, input);
    if (!state) { omittedEvidenceCount += 1; continue; }
    possibleDeadlines.push({ ...item, evidenceState: state });
  }

  const sender = evidenceItems.find((item) => item.kind === "sender")?.value ?? "Sender not evidence-bound";
  return GroundedAnalysisSchema.parse({
    category: draft.category,
    letterType: draft.letterType,
    sender,
    plainSummary: draft.plainSummary,
    whatItMayMean: draft.whatItMayMean,
    evidenceItems,
    possibleDeadlines,
    suggestedNextSteps: draft.suggestedNextSteps,
    questionsForSender: draft.questionsForSender,
    honestyNotes: draft.honestyNotes,
    omittedEvidenceCount,
    manualVerificationRequired: true,
    clarificationDraft: clarificationDraft(evidenceItems),
    helpResources: HELP_RESOURCES[draft.category],
  });
}

export function verifyGroundedAnalysis(value: unknown, inputValue: unknown): string[] {
  const parsed = GroundedAnalysisSchema.safeParse(value);
  const input = LetterRequestSchema.safeParse(inputValue);
  if (!parsed.success || !input.success) return ["schema_invalid"];
  const failures: string[] = [];
  for (const item of parsed.data.evidenceItems) {
    const expected = evidenceState(item.sourceId, item.evidenceQuote, item.value, input.data);
    if (!expected || expected !== item.evidenceState) failures.push("evidence_state_invalid");
  }
  for (const item of parsed.data.possibleDeadlines) {
    const expected = evidenceState(item.sourceId, item.evidenceQuote, item.dateAsWritten, input.data);
    if (!expected || expected !== item.evidenceState) failures.push("evidence_state_invalid");
  }
  if (!parsed.data.manualVerificationRequired) failures.push("verification_flag_removed");
  if (JSON.stringify(parsed.data.helpResources) !== JSON.stringify(HELP_RESOURCES[parsed.data.category])) {
    failures.push("help_resource_not_allowlisted");
  }
  const expectedSender = parsed.data.evidenceItems.find((item) => item.kind === "sender")?.value ?? "Sender not evidence-bound";
  if (parsed.data.sender !== expectedSender) failures.push("sender_not_evidence_bound");
  if (JSON.stringify(parsed.data.clarificationDraft) !== JSON.stringify(clarificationDraft(parsed.data.evidenceItems))) {
    failures.push("clarification_not_deterministic");
  }
  return [...new Set(failures)];
}
