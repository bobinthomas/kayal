"use client";

import { useRef, useState } from "react";
import { smallImage, uploadMenuImage } from "@/lib/api";

/**
 * Thumbnail + upload/replace/remove. Uploads straight away (the photo is
 * shrunk in the browser first) and reports the stored URL, or null on remove.
 *
 * Two inputs: "Take photo" opens the phone's rear camera directly (for
 * adding stock while walking the aisles); "Choose" opens the gallery or, on a
 * computer, the file picker. Desktop browsers ignore `capture`, so there both
 * open a file picker.
 */
export default function PhotoPicker({
  url,
  hint,
  onChange,
  compact = false,
}: {
  url: string | null;
  hint?: string;
  onChange: (url: string | null) => Promise<unknown> | void;
  compact?: boolean;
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

  const size = compact ? "h-14 w-14" : "h-24 w-24";
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => (compact ? fileRef : cameraRef).current?.click()}
        className={`${size} shrink-0 overflow-hidden rounded-xl border-2 border-dashed border-leaf/25 bg-white`}
        aria-label={url ? "Change photo" : "Add photo"}
      >
        {busy ? (
          <span className="grid h-full w-full place-items-center text-xs text-ink/50">Uploading…</span>
        ) : url ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin thumbnail of an arbitrary uploaded URL
          <img src={smallImage(url)} alt="" className="h-full w-full object-cover" />
        ) : (
          <span className="grid h-full w-full place-items-center text-2xl text-ink/40">📷</span>
        )}
      </button>
      <div className="min-w-0 space-y-1">
        {hint && <p className="text-ink/60">{hint}</p>}
        <div className="flex flex-wrap gap-2">
          {!compact && (
            <button
              type="button"
              disabled={busy}
              onClick={() => cameraRef.current?.click()}
              className="rounded-full bg-leaf px-4 py-2 font-medium text-cream disabled:opacity-60"
            >
              {url ? "Retake photo" : "Take photo"}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className={
              compact
                ? "rounded-full bg-leaf px-3 py-1 font-medium text-cream disabled:opacity-60"
                : "rounded-full border border-leaf/25 px-4 py-2 font-medium text-leaf disabled:opacity-60"
            }
          >
            {busy ? "Uploading…" : compact ? (url ? "Change photo" : "Add photo") : "Choose from gallery"}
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
      <input ref={fileRef} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => onFile(e.currentTarget)} />
    </div>
  );
}
