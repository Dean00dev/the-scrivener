# Privacy and data flow

Official letters can contain names, addresses, health information, financial
details, benefits information, reference numbers, and information about other
people. Deployers must complete their own data-protection assessment; this is
technical disclosure, not legal advice.

## Shipped behaviour

- Text, context, and base64 images remain in browser memory until reset,
  navigation, refresh, or tab closure.
- The browser uses no local storage, cookies, analytics, or external webfonts.
- The server does not intentionally log request bodies or persist letters.
- Mock mode makes no external model request and cannot read images.
- Anthropic mode sends text, context, and images to the configured Anthropic API
  account for processing.
- In-memory rate limiting may temporarily process a network address.

No operator should claim “nothing is stored” without checking hosting logs,
reverse proxies, monitoring, backups, provider retention, browsers, and all code
changes.

## Operator responsibilities

Provide clear privacy information before collection. Document purpose, lawful
basis, any special-category conditions, processors, transfers, retention,
deletion, access controls, incident response, and whether a DPIA is required.
Collect only what is needed and do not reuse letter contents for advertising,
profiling, or unrelated training.
