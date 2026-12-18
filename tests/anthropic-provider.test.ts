import { afterEach, describe, expect, it, vi } from "vitest";

import { AnthropicProvider } from "../server/provider.ts";

// Exercises the real SDK request and response path against a fake endpoint,
// so an SDK upgrade that changes request shape or parsing fails here.
function fakeMessagesApi(replyText: string) {
  const calls: { url: string; body: any }[] = [];
  vi.stubGlobal("fetch", async (url: unknown, init: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init.body)) });
    return new Response(
      JSON.stringify({
        id: "msg_test", type: "message", role: "assistant", model: "test-model",
        stop_reason: "end_turn", stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
        content: [{ type: "text", text: replyText }],
      }),
      { status: 200, headers: { "content-type": "application/json" } },
    );
  });
  return calls;
}

const draft = {
  category: "housing", letterType: "Rent notice", plainSummary: "A rent letter.",
  whatItMayMean: ["Rent may be due."], evidenceItems: [], possibleDeadlines: [],
  suggestedNextSteps: ["Check the date."], questionsForSender: ["What is owed?"], honestyNotes: "Test.",
};

afterEach(() => vi.unstubAllGlobals());

describe("AnthropicProvider against a fake Messages API", () => {
  it("sends images before text and parses the JSON reply", async () => {
    const calls = fakeMessagesApi("Here you go:\n```json\n" + JSON.stringify(draft) + "\n```");
    const result = await new AnthropicProvider("sk-test", "test-model").analyse({
      letterText: "Dear tenant, rent is due on 1 January 2027.",
      context: "",
      images: [{ mediaType: "image/png", data: "iVBORw0KGgo=" }],
    } as never);

    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.url).toBe("https://api.anthropic.com/v1/messages");
    const content = call.body.messages[0].content;
    expect(content.map((block: { type: string }) => block.type)).toEqual(["image", "text"]);
    expect(content[0].source).toEqual({ type: "base64", media_type: "image/png", data: "iVBORw0KGgo=" });
    expect(call.body.model).toBe("test-model");
    expect(typeof call.body.system).toBe("string");
    expect(result.category).toBe("housing");
  });

  it("rejects a reply with no JSON object", async () => {
    fakeMessagesApi("Sorry, I cannot help with that.");
    await expect(
      new AnthropicProvider("sk-test", "test-model").analyse({ letterText: "x", context: "", images: [] } as never),
    ).rejects.toThrow(/no JSON object/);
  });
});
