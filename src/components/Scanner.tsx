import { Camera, Check, ImagePlus, ScanLine, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { inspectLabel } from "@/mock/label";
import type { DemoFleet, Part } from "@/mock/schema";

type NativeReader = new () => { detect: (image: HTMLCanvasElement) => Promise<{ rawValue: string }[]> };
const types = ["image/jpeg", "image/png", "image/webp"];

async function drawImage(file: File, canvas: HTMLCanvasElement, signal: AbortSignal) {
  if (!types.includes(file.type)) throw new Error("Choose a JPEG, PNG or WebP photo.");
  if (file.size > 12 * 1024 * 1024) throw new Error("Choose an image smaller than 12 MB.");
  const source = URL.createObjectURL(file);
  try {
    const photo = new Image();
    photo.src = source;
    await photo.decode().catch(() => {
      throw new Error("Couldn’t open this photo. Try another image.");
    });
    signal.throwIfAborted();
    const max = Math.max(photo.naturalWidth, photo.naturalHeight);
    if (!max || photo.naturalWidth * photo.naturalHeight > 50000000)
      throw new Error("Choose a smaller photo or crop to the part label.");
    const scale = Math.min(1600 / max, 2);
    canvas.width = Math.max(1, Math.round(photo.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(photo.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Preview unavailable. Choose a part below.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(source);
  }
}

async function scanCodes(canvas: HTMLCanvasElement, parts: Part[], signal: AbortSignal) {
  const detector = (window as Window & { BarcodeDetector?: NativeReader }).BarcodeDetector;
  if (detector) {
    try {
      const codes = await new detector().detect(canvas);
      const found = inspectLabel(codes.map((c) => c.rawValue).join("\n"), parts);
      if (found.matches.length || found.references.length) return found;
    } catch {
      /* Use text recognition if native barcode detection is unavailable. */
    }
  }
  signal.throwIfAborted();
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const base = `${window.location.origin}/scan/`;
  signal.throwIfAborted();
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`,
    workerBlobURL: false,
    corePath: `${base}core.wasm.js`,
    langPath: base,
    cacheMethod: "none",
    errorHandler: () => {},
  });
  let stopped = false;
  const terminate = () => {
    if (stopped) return;
    stopped = true;
    void worker.terminate();
  };
  signal.addEventListener("abort", terminate, { once: true });
  try {
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: "200" });
    const { data } = await worker.recognize(canvas);
    const found = inspectLabel(data.text, parts);
    if (found.matches.length || found.references.length) return found;
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    // Oversized, bold labels can split one printed zero into two characters.
    // Read again at a smaller scale without relaxing the full-SKU check.
    const retry = await worker.recognize(scaledPhoto(canvas, 800) ?? canvas);
    return inspectLabel(retry.data.text, parts);
  } finally {
    signal.removeEventListener("abort", terminate);
    // The read might have been cancelled while Tesseract was still starting.
    terminate();
  }
}

function scaledPhoto(source: HTMLCanvasElement, maxEdge: number) {
  const ratio = maxEdge / Math.max(source.width, source.height);
  if (ratio >= 1) return source;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * ratio));
  canvas.height = Math.max(1, Math.round(source.height * ratio));
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function thumbnail(source: HTMLCanvasElement) {
  return scaledPhoto(source, 240)?.toDataURL("image/jpeg", 0.82);
}

export function Scanner({
  fleet,
  onSelect,
}: {
  fleet: DemoFleet;
  onSelect: (code: string, photo?: string) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const library = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef<AbortController | null>(null);
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState(false);
  const [loading, setLoading] = useState(false);
  const [choice, setChoice] = useState("");
  const [matches, setMatches] = useState<Part[]>([]);
  const [references, setReferences] = useState<string[]>([]);
  useEffect(
    () => () => {
      current.current?.abort();
    },
    [],
  );
  const selected = fleet.parts.find((p) => p.sku === choice);
  const choose = (code: string) =>
    onSelect(code, photo && canvas.current ? thumbnail(canvas.current) : undefined);
  async function read(field: HTMLInputElement) {
    const file = field.files?.[0];
    const preview = canvas.current;
    field.value = "";
    if (!file || !preview) return;
    current.current?.abort();
    const operation = new AbortController();
    current.current = operation;
    const { signal } = operation;
    setMessage("Opening photo…");
    setPhoto(false);
    setLoading(true);
    setMatches([]);
    setReferences([]);
    setChoice("");
    const timer = window.setTimeout(() => {
      if (signal.aborted) return;
      operation.abort();
      setLoading(false);
      setMessage("Reading the label took too long. Choose the part below or try a clearer photo.");
    }, 20000);
    let decoded = false;
    try {
      await drawImage(file, preview, signal);
      signal.throwIfAborted();
      decoded = true;
      setPhoto(true);
      setMessage("Reading the label on this device…");
      const results = await scanCodes(preview, fleet.parts, signal);
      signal.throwIfAborted();
      setMatches(results.matches);
      setReferences(results.references);
      if (!results.references.length && results.matches.length === 1) setChoice(results.matches[0].sku);
      setMessage(
        results.references.length
          ? "An older or unverified number is on the label. Check the reference before choosing a replacement."
          : results.matches.length
            ? "Check the suggested SKU against the label before continuing."
            : "No matching SKU found. Retake the label photo or choose the part below.",
      );
    } catch (error) {
      if (!signal.aborted)
        setMessage(
          !decoded && error instanceof Error
            ? error.message
            : "The scanner couldn’t read the label. You can still choose the part below.",
        );
    } finally {
      window.clearTimeout(timer);
      if (!signal.aborted) setLoading(false);
    }
  }
  return (
    <div className="stack scan-panel">
      <p>
        Photograph a printed SKU, or use a photo of the damaged part to help you choose it from the catalog.
      </p>
      <div className="scan-preview" data-busy={loading}>
        <canvas aria-label="Selected photo" hidden={!photo} ref={canvas} />
        {!photo && (
          <div>
            <ScanLine size={38} />
            <strong>Center the part label</strong>
            <small>JPEG, PNG or WebP · Up to 12 MB</small>
          </div>
        )}
      </div>
      <div className="photo-actions">
        <input
          hidden
          aria-label="Camera photo"
          type="file"
          ref={camera}
          accept={types.join(",")}
          capture="environment"
          onChange={(e) => void read(e.currentTarget)}
        />
        <input
          hidden
          aria-label="Upload photo"
          type="file"
          ref={library}
          accept={types.join(",")}
          onChange={(e) => void read(e.currentTarget)}
        />
        <button type="button" className="secondary" onClick={() => camera.current?.click()}>
          <Camera size={17} />
          Take photo
        </button>
        <button type="button" className="secondary" onClick={() => library.current?.click()}>
          <ImagePlus size={17} />
          Choose file
        </button>
      </div>
      {message && (
        <p className="scan-status" role="status">
          {message}
        </p>
      )}
      {references.map((code) => (
        <button
          type="button"
          key={code}
          className="secondary"
          disabled={loading}
          onClick={() => choose(code)}
        >
          <ScanLine size={17} />
          Check {code} in chat
        </button>
      ))}
      {matches.length > 0 && (
        <div className="scan-hits">
          {matches.map((p) => (
            <button
              key={p.sku}
              className="secondary"
              type="button"
              aria-pressed={choice === p.sku}
              onClick={() => setChoice(p.sku)}
            >
              {choice === p.sku && <Check size={15} />} {p.name} · {p.sku}
            </button>
          ))}
        </div>
      )}
      <label>
        Part or SKU
        <select
          value={choice}
          onChange={(e) => {
            current.current?.abort();
            setLoading(false);
            setMessage("");
            setChoice(e.target.value);
          }}
        >
          <option value="">Choose from {fleet.name}</option>
          {fleet.parts.map((p) => (
            <option key={p.sku} value={p.sku}>
              {p.name} · {p.sku}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="primary"
        disabled={loading || !selected}
        onClick={() => {
          if (selected) choose(selected.sku);
        }}
      >
        Use {selected?.sku ?? "selected part"} in chat
      </button>
      <small className="privacy">
        <ShieldCheck size={15} /> Photos stay on this device. Scanning reads labels only and cannot diagnose
        damage.
      </small>
    </div>
  );
}
