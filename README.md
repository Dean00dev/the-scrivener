# The Scrivener

> Separate what an official letter says from what an AI thinks it may mean.

The Scrivener is an early, UK-oriented reading-support prototype for people who
find official letters frightening or difficult to understand. It separates
quoted evidence from interpretation, marks image OCR as unverified, and produces
a neutral clarification template rather than asserting legal rights.

> [!WARNING]
> The Scrivener is not legal, financial, debt, housing, benefits, medical, or
> professional advice. It cannot establish that a notice, decision, deadline,
> debt, eviction, appeal, entitlement, or process is legally valid. Compare every
> result with the original letter and obtain qualified human help where needed.

## What version 0.1.0 establishes

- Browser code contains no provider secret.
- Default mock mode makes no external model call and creates no API charge.
- Pasted-text evidence must use a quote in the submitted text, and the claimed
  value must appear inside that quote.
- Image-derived OCR is always labelled `UNVERIFIED_IMAGE_OCR`.
- Invalid source identifiers and unmatched text evidence are omitted.
- Every possible deadline remains a date to verify, not a proven legal deadline.
- Human-help links come from a maintained allowlist, never model output.
- The reply uses fixed, application-owned clarification questions; model prose
  cannot turn it into an appeal, concession, waiver, or assertion of a right.
- Printed output retains the manual-verification and safety warnings.
- Model policy and untrusted document content occupy separate message roles.

## What it does not establish

- OCR accuracy or completeness.
- Correct interpretation of a letter.
- Current law, policy, process, entitlement, or deadline calculation.
- That the maintained links are complete or suitable for every UK nation.
- Compliance, professional review, accessibility certification, or fitness for
  a real dispute.

## Run in safe mock mode

Requirements: Node.js 20 or later.

```bash
npm install
npm run dev
```

Open `http://localhost:5173`. Mock mode demonstrates the evidence pipeline using
pasted text. It deliberately does not OCR images or interpret legal meaning.

## Optional Anthropic mode

Copy `.env.example` to `.env`, then configure `MODEL_PROVIDER=anthropic`, a
server-side `ANTHROPIC_API_KEY`, and an `ANTHROPIC_MODEL` available to the
operator. Never commit the key or expose it to browser code.

External mode sends the pasted letter, personal context, and uploaded images to
the configured Anthropic API account and may create charges. The operator is
responsible for privacy information, lawful processing, provider retention,
security, and cost controls. See [PRIVACY.md](PRIVACY.md).

## Verify

```bash
npm ci
npm run check
```

## Architecture

```mermaid
flowchart TD
    L["Untrusted letter"] --> S["Bounded server"]
    S --> P["Mock or opt-in provider"]
    P --> D["Untrusted analysis draft"]
    D --> G["Evidence grounding"]
    G --> R["Manual-verification result"]
    A["Maintained help allowlist"] --> R
```

## Provenance

Version 0.1.0 is a hardened reconstruction of Dean Egan's original single-file
The Scrivener prototype. Its plain-language, phone-first concept remains. The
server boundary, mock mode, evidence states, source checking, allowlisted help,
neutral reply, adversarial tests, and publication documentation are new.

## Contributing and licence

Read [SAFETY.md](SAFETY.md), [PRIVACY.md](PRIVACY.md), and
[CONTRIBUTING.md](CONTRIBUTING.md) first. Security reports follow
[SECURITY.md](SECURITY.md). MIT licensed; see [LICENSE](LICENSE).
