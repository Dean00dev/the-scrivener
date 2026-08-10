# Contributing

Read `SAFETY.md` and `PRIVACY.md` before changing code. Discuss changes to
evidence states, deadlines, help links, provider prompts, or reply generation in
an issue first.

```bash
npm ci
npm run dev
npm run check
```

Use synthetic letters in tests and screenshots. Every change to a public claim
needs a regression test. Keep mock mode as the default, secrets server-side,
image OCR unverified, and model-generated contacts out of the output.
