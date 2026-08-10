import express, { type ErrorRequestHandler } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";

import { AnalysisDraftSchema, LetterRequestSchema, groundAnalysis, verifyGroundedAnalysis } from "../src/contracts.js";
import type { AnalysisProvider } from "./provider.js";

export function createApp(provider: AnalysisProvider, options: { rateLimitEnabled?: boolean } = {}) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "18mb", strict: true }));
  if (options.rateLimitEnabled !== false) {
    app.use("/api", rateLimit({ windowMs: 10 * 60 * 1_000, limit: 20, standardHeaders: "draft-8", legacyHeaders: false }));
  }

  app.get("/api/health", (_request, response) => response.json({ ok: true }));
  app.get("/api/config", (_request, response) => response.json(provider.config));

  app.post("/api/analyse", async (request, response, next) => {
    const parsed = LetterRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: "The letter input was invalid or too large." });
      return;
    }
    try {
      const candidate = await provider.analyse(parsed.data);
      const output = AnalysisDraftSchema.safeParse(candidate);
      if (!output.success) throw new Error("Provider returned an invalid analysis.");
      const grounded = groundAnalysis(output.data, parsed.data);
      if (verifyGroundedAnalysis(grounded, parsed.data).length > 0) {
        throw new Error("Grounded output failed independent verification.");
      }
      response.json(grounded);
    } catch (error) {
      next(error);
    }
  });

  const errors: ErrorRequestHandler = (error, _request, response, _next) => {
    if (error?.type === "entity.parse.failed") {
      response.status(400).json({ error: "The request was invalid JSON." });
      return;
    }
    if (error?.type === "entity.too.large") {
      response.status(413).json({ error: "The letter or images were too large." });
      return;
    }
    response.status(502).json({ error: "The letter service could not produce a valid evidence-bound result." });
  };
  app.use(errors);
  return app;
}
