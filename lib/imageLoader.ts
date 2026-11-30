"use client";

/**
 * Custom next/image loader for the static export (next.config.ts: images.loaderFile).
 *
 * Maps a local photo to the nearest pre-built WebP variant from
 * scripts/build-image-variants.mjs: the smallest variant at least as wide as
 * the requested width, or the widest one available. Anything without a
 * variant (SVGs, small files, absolute URLs, images added since the last
 * build) is returned unchanged.
 *
 * The variant list is inlined at build time by next.config.ts as
 * process.env.IMAGE_VARIANTS.
 */
const variants: Record<string, { hash: string; widths: number[] }> = JSON.parse(
  process.env.IMAGE_VARIANTS || "{}",
);

export default function imageLoader({ src, width }: { src: string; width: number; quality?: number }) {
  const entry = variants[src];
  if (!entry || entry.widths.length === 0) return src;
  const { hash, widths } = entry;
  const chosen = widths.find((w) => w >= width) ?? widths[widths.length - 1];
  const base = src.slice("/images/".length).replace(/\.[^./]+$/, "");
  return `/_img/${base}.${hash}-${chosen}.webp`;
}
