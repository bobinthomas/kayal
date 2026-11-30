#!/usr/bin/env node
/**
 * Writes responsive WebP variants of every photo under public/images/ to
 * public/_img/, mirroring paths:
 *
 *   public/images/home-figma/duck.jpg  ->  public/_img/home-figma/duck.3f9a1c2e-640.webp
 *                                          public/_img/home-figma/duck.3f9a1c2e-960.webp ...
 *
 * The 8-character hash is taken from the source file's bytes, so a photo
 * replaced under the same name gets new variant URLs. That is what makes the
 * one-year immutable Cache-Control on /_img/* in public/_headers safe.
 *
 * Widths are 640, 960, 1280 and 1920, never upscaled: a source narrower than
 * 1920 also gets one variant at its own width. SVGs and files under 20 KB are
 * skipped, so they keep being served as they are.
 *
 * It also writes lib/generated/image-variants.json
 * ({ "/images/...": { "hash": "3f9a1c2e", "widths": [640, 960] } }),
 * which next.config.ts inlines for the custom image loader (lib/imageLoader.ts).
 * Both outputs are gitignored and rebuilt on every `npm run build` (prebuild),
 * so images added through /admin get variants on the next Workers Build.
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC_DIR = path.join(ROOT, "public", "images");
const OUT_DIR = path.join(ROOT, "public", "_img");
const MANIFEST = path.join(ROOT, "lib", "generated", "image-variants.json");

const WIDTHS = [640, 960, 1280, 1920];
const MIN_BYTES = 20 * 1024;
const RASTER = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const QUALITY = 78;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

async function exists(file) {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

async function run() {
  const manifest = {};
  let written = 0;
  let reused = 0;

  for await (const file of walk(SRC_DIR)) {
    if (!RASTER.has(path.extname(file).toLowerCase())) continue;
    const info = await stat(file);
    if (info.size < MIN_BYTES) continue;

    const bytes = await readFile(file);
    const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 8);
    const { width: srcWidth } = await sharp(bytes).metadata();
    if (!srcWidth) continue;
    const widths = WIDTHS.filter((w) => w < srcWidth);
    if (srcWidth <= WIDTHS[WIDTHS.length - 1]) widths.push(srcWidth);

    const rel = path.relative(SRC_DIR, file).split(path.sep).join("/");
    const base = rel.slice(0, -path.extname(rel).length);
    await mkdir(path.join(OUT_DIR, path.dirname(rel)), { recursive: true });

    for (const w of widths) {
      const out = path.join(OUT_DIR, `${base}.${hash}-${w}.webp`);
      if (await exists(out)) {
        reused++;
        continue;
      }
      await sharp(bytes).resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toFile(out);
      written++;
    }
    manifest[`/images/${rel}`] = { hash, widths };
  }

  await mkdir(path.dirname(MANIFEST), { recursive: true });
  await writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(
    `image variants: ${Object.keys(manifest).length} sources, ${written} written, ${reused} up to date`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
