import { useEffect, useRef, useState } from "react";

import { analyseLetter, getProviderConfig } from "./api.ts";
import {
  MAX_IMAGE_BYTES,
  MAX_IMAGES,
  type GroundedAnalysis,
  type ImageInput,
  type ProviderConfig,
} from "./contracts.ts";

const SUPPORTED_IMAGES = new Set(["image/jpeg", "image/png", "image/webp"]);

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function fileToInput(file: File): Promise<ImageInput> {
  return new Promise((resolve, reject) => {
    if (!SUPPORTED_IMAGES.has(file.type)) { reject(new Error(`${file.name}: use JPEG, PNG, or WebP.`)); return; }
    if (file.size > MAX_IMAGE_BYTES) { reject(new Error(`${file.name}: each image must be 4 MB or smaller.`)); return; }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`${file.name}: the image could not be read.`));
    reader.onload = () => {
      const value = String(reader.result);
      const comma = value.indexOf(",");
      if (comma < 0) { reject(new Error(`${file.name}: the image encoding was invalid.`)); return; }
      resolve({ name: file.name, mediaType: file.type as ImageInput["mediaType"], data: value.slice(comma + 1) });
    };
    reader.readAsDataURL(file);
  });
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="card"><h2>{title}</h2>{children}</section>;
}

function PrivacyNotice({ config }: { config: ProviderConfig | null }) {
  if (!config) return <p className="small-note">Checking this installation's data route…</p>;
  return config.provider === "mock"
    ? <p className="small-note">Demo mode: no external model receives the letter and no API charges are created.</p>
    : <p className="small-note">External-model mode: pasted text, context, and images are sent to this installation's configured Anthropic API account. Provider retention and charges may apply.</p>;
}

export default function App() {
  const [screen, setScreen] = useState<"input" | "reading" | "result">("input");
  const [letterText, setLetterText] = useState("");
  const [context, setContext] = useState("");
  const [images, setImages] = useState<ImageInput[]>([]);
  const [result, setResult] = useState<GroundedAnalysis | null>(null);
  const [config, setConfig] = useState<ProviderConfig | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void getProviderConfig().then(setConfig).catch((value: unknown) => setError(errorText(value)));
  }, []);

  const addImages = async (files: FileList | null) => {
    if (!files) return;
    setError("");
    const remaining = MAX_IMAGES - images.length;
    const selected = Array.from(files);
    if (selected.length > remaining) {
      setError(`You can add at most ${MAX_IMAGES} images. Remove a page before adding another.`);
      return;
    }
    try {
      const converted = await Promise.all(selected.map(fileToInput));
      const combinedLength = [...images, ...converted].reduce((total, image) => total + image.data.length, 0);
      if (combinedLength > 16_200_000) throw new Error("The combined images are too large. Use clearer, smaller photographs.");
      setImages((current) => [...current, ...converted]);
    } catch (value) {
      setError(errorText(value));
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const run = async () => {
    if (!config || (!letterText.trim() && images.length === 0)) {
      setError("Paste the letter text or add at least one photograph.");
      return;
    }
    setError("");
    setScreen("reading");
    try {
      setResult(await analyseLetter({ letterText: letterText.trim(), context: context.trim(), images }));
      setScreen("result");
    } catch (value) {
      setError(errorText(value));
      setScreen("input");
    }
  };

  const copyDraft = async () => {
    if (!result) return;
    const draft = result.clarificationDraft;
    try {
      await navigator.clipboard.writeText(`To: ${draft.to}\nSubject: ${draft.subject}\n\n${draft.body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2_000);
    } catch {
      setError("Copy did not work. Press and hold the draft to select it instead.");
    }
  };

  const reset = () => {
    setScreen("input"); setLetterText(""); setContext(""); setImages([]); setResult(null); setError(""); setCopied(false);
  };

  return (
    <main className="app-shell">
      <header className="masthead">
        <p className="eyebrow">Evidence-bound reading prototype</p>
        <h1>The Scrivener</h1>
        <p>Separate what an official letter says from what an AI thinks it may mean.</p>
      </header>

      <aside className="boundary"><strong>Important:</strong> This tool is not legal, benefits, housing, debt, financial, or medical advice. Verify every date and action against the original letter and a qualified human source.</aside>

      {screen === "input" && (
        <>
          <Card title="1 · The letter">
            <label htmlFor="letter">Paste the text</label>
            <textarea id="letter" value={letterText} onChange={(event) => setLetterText(event.target.value)} maxLength={30_000} rows={9} placeholder="Paste the letter exactly as written…" />
            <p className="or">or</p>
            <button className="button upload" onClick={() => fileInput.current?.click()}>Photograph pages ({images.length}/{MAX_IMAGES})</button>
            <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" multiple capture="environment" onChange={(event) => void addImages(event.target.files)} className="visually-hidden" />
            {images.length > 0 && <ul className="file-list">{images.map((image, index) => <li key={`${image.name}-${index}`}><span>Page {index + 1}: {image.name}</span><button aria-label={`Remove page ${index + 1}`} onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Remove</button></li>)}</ul>}
          </Card>
          <Card title="2 · Context (optional)">
            <label htmlFor="context">Facts you want considered</label>
            <textarea id="context" value={context} onChange={(event) => setContext(event.target.value)} maxLength={2_000} rows={4} placeholder="For example: I already asked the sender to explain this once." />
          </Card>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button primary" disabled={!config} onClick={() => void run()}>Create an evidence-bound draft</button>
          <PrivacyNotice config={config} />
          <p className="small-note">Images are limited to four JPEG, PNG, or WebP files of 4 MB each. This interface does not use analytics or browser storage.</p>
        </>
      )}

      {screen === "reading" && <div className="status" role="status" aria-live="polite" aria-busy="true"><span aria-hidden="true">✒️</span><h2>Separating evidence from interpretation…</h2><p>Your letter remains on this page if the request fails.</p></div>}

      {screen === "result" && result && (
        <>
          <section className="draft-warning"><h2>AI draft—manual verification required</h2><p>No date below has been proven to be a legally valid deadline. Image text is never marked verified.</p></section>
          <Card title="What this may be">
            <p><strong>{result.letterType}</strong></p>
            <p>Sender: {result.sender}</p>
            <p>{result.plainSummary}</p>
          </Card>

          {result.possibleDeadlines.length > 0 && <Card title="Possible dates to check">
            {result.possibleDeadlines.map((item, index) => <article className="evidence" key={`${item.dateAsWritten}-${index}`}>
              <h3>{item.dateAsWritten}</h3>
              <p className={`badge ${item.evidenceState === "TEXT_QUOTE_MATCHED" ? "matched" : "unverified"}`}>{item.evidenceState === "TEXT_QUOTE_MATCHED" ? "Quote matched pasted text" : "Unverified image OCR"}</p>
              <blockquote>“{item.evidenceQuote}” <cite>— {item.sourceId}</cite></blockquote>
              <p>{item.whatItMayMean}</p><p><strong>Verify:</strong> {item.actionToVerify}</p>
            </article>)}
          </Card>}

          <Card title="Extracted evidence">
            {result.evidenceItems.length === 0 ? <p>No evidence-bound facts survived validation.</p> : result.evidenceItems.map((item, index) => <article className="evidence" key={`${item.kind}-${index}`}>
              <h3>{item.kind}: {item.value}</h3>
              <p className={`badge ${item.evidenceState === "TEXT_QUOTE_MATCHED" ? "matched" : "unverified"}`}>{item.evidenceState === "TEXT_QUOTE_MATCHED" ? "Quote matched pasted text" : "Unverified image OCR"}</p>
              <blockquote>“{item.evidenceQuote}” <cite>— {item.sourceId}</cite></blockquote>
            </article>)}
            {result.omittedEvidenceCount > 0 && <p className="warning">{result.omittedEvidenceCount} claimed item(s) were omitted because their evidence binding failed.</p>}
          </Card>

          <Card title="What it may mean—not a ruling"><ul>{result.whatItMayMean.map((item) => <li key={item}>{item}</li>)}</ul></Card>
          <Card title="Suggested checks"><ul>{result.suggestedNextSteps.map((item) => <li key={item}>{item}</li>)}</ul></Card>

          <Card title="Neutral clarification template">
            <p className="small-note">This asks for information. It does not appeal, accept, waive, or assert a legal right. Review it before sending.</p>
            <p>To: {result.clarificationDraft.to}<br />Subject: {result.clarificationDraft.subject}</p>
            <pre>{result.clarificationDraft.body}</pre>
            <button className="button primary" onClick={() => void copyDraft()}>{copied ? "✓ Copied" : "Copy clarification template"}</button>
          </Card>

          <Card title="Independent human help">
            {result.helpResources.map((resource) => <p key={resource.url}><a href={resource.url} target="_blank" rel="noreferrer">{resource.name}</a><br /><span>{resource.why} Link checked {resource.lastChecked}.</span></p>)}
          </Card>

          {result.honestyNotes && <Card title="Honesty note"><p>{result.honestyNotes}</p></Card>}
          {error && <p className="error" role="alert">{error}</p>}
          <button className="button secondary" onClick={reset}>Read another letter</button>
        </>
      )}
    </main>
  );
}
