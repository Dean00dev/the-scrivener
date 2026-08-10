import {
  GroundedAnalysisSchema,
  ProviderConfigSchema,
  type GroundedAnalysis,
  type LetterRequest,
  type ProviderConfig,
} from "./contracts.ts";

async function request(path: string, init?: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 60_000);
  try {
    const response = await fetch(path, { ...init, signal: controller.signal });
    const value: unknown = await response.json().catch(() => ({}));
    if (!response.ok) {
      const message = typeof value === "object" && value !== null && "error" in value
        ? String(value.error)
        : "The service could not complete that request.";
      throw new Error(message);
    }
    return value;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new Error("The service took too long to respond. Your letter remains on this page.");
    }
    throw error;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function getProviderConfig(): Promise<ProviderConfig> {
  return ProviderConfigSchema.parse(await request("/api/config"));
}

export async function analyseLetter(input: LetterRequest): Promise<GroundedAnalysis> {
  return GroundedAnalysisSchema.parse(await request("/api/analyse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  }));
}
