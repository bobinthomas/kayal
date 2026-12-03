"use client";

import { useRef, useState } from "react";
import { smallImage, uploadMenuImage } from "@/lib/api";

/**
 * Photo upload/replace/remove. Uploads straight away (the photo is shrunk in
 * the browser first) and reports the stored URL, or null on remove.
 *
 *   "default" – thumbnail + "Take photo" / "Choose from gallery" buttons (Settings).
 *   "box"     – large tap target for the add/edit form. One file input without
 *               `capture`, so phones offer both the camera and the gallery.
 *   "thumb"   – small square on an item card; tapping it changes the photo.
 */
export default function PhotoPicker({
  url,
  hint,
  onChange,
  variant = "default",
}: {
  url: string | null;
  hint?: string;
  onChange: (url: string | null) => Promise<unknown> | void;
  variant?: "default" | "box" | "thumb";
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onFile(input: HTMLInputElement | null) {
    const file = input?.files?.[0];
    if (!file) return;
    setBusy(true);
    setError(null);
    const r = await uploadMenuImage(file);
    if (r.ok) await onChange(r.url);
    else setError(r.error);
    setBusy(false);
    if (input) input.value = "";
  }

  const pick = () => fileRef.current?.click();
  const fileInput = (
    <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.currentTarget)} />
  );
  const preview = (u: string) => (
    // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of an arbitrary uploaded URL
    <img src={smallImage(u)} alt="" className="h-full w-full object-cover" />
  );

  if (variant === "thumb") {
    return (
      <div className="shrink-0">
        <button
          type="button"
          disabled={busy}
          onClick={pick}
          title={error ?? undefined}
          aria-label={url ? "Change photo" : "Add photo"}
          className={`grid h-14 w-14 place-items-center overflow-hidden rounded-lg bg-surface ${error ? "ring-2 ring-chilli" : ""}`}
        >
          {busy ? <span className="text-[10px] text-muted">Uploading…</span> : url ? preview(url) : <CameraIcon className="h-5 w-5 text-muted" />}
        </button>
        {fileInput}
      </div>
    );
  }

  if (variant === "box") {
    return (
      <div>
        {url && !busy ? (
          <div className="flex items-center gap-3">
            <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-surface">{preview(url)}</div>
            <div className="flex flex-col items-start gap-1">
              <button type="button" onClick={pick} className="font-semibold text-leaf">
                Change photo
              </button>
              <button type="button" onClick={() => onChange(null)} className="text-muted">
                Remove
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={pick}
            className="flex h-28 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-line bg-surface text-muted"
          >
            <CameraIcon className="h-7 w-7" />
            <span className="font-medium">{busy ? "Uploading…" : "Tap to upload / take photo"}</span>
          </button>
        )}
        {error && <p className="mt-1 font-medium text-chilli">{error}</p>}
        {fileInput}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => cameraRef.current?.click()}
        className="h-24 w-24 shrink-0 overflow-hidden rounded-xl border-2 border-dashed border-leaf/25 bg-white"
        aria-label={url ? "Change photo" : "Add photo"}
      >
        {busy ? (
          <span className="grid h-full w-full place-items-center text-xs text-ink/50">Uploading…</span>
        ) : url ? (
          preview(url)
        ) : (
          <span className="grid h-full w-full place-items-center text-2xl text-ink/40">📷</span>
        )}
      </button>
      <div className="min-w-0 space-y-1">
        {hint && <p className="text-ink/60">{hint}</p>}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => cameraRef.current?.click()}
            className="rounded-full bg-leaf px-4 py-2 font-medium text-cream disabled:opacity-60"
          >
            {url ? "Retake photo" : "Take photo"}
          </button>
          <button type="button" disabled={busy} onClick={pick} className="rounded-full border border-leaf/25 px-4 py-2 font-medium text-leaf disabled:opacity-60">
            {busy ? "Uploading…" : "Choose from gallery"}
          </button>
          {url && !busy && (
            <button type="button" onClick={() => onChange(null)} className="rounded-full border px-3 py-1">
              Remove
            </button>
          )}
        </div>
        {error && <p className="font-medium text-chilli">{error}</p>}
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.currentTarget)} />
      {fileInput}
    </div>
  );
}

function CameraIcon({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}
