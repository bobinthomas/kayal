import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// Written by scripts/build-image-variants.mjs (run as `prebuild`). When it is
// missing, as under `next dev` before a build, the loader serves originals.
const variantsFile = path.join(__dirname, "lib", "generated", "image-variants.json");
const imageVariants = existsSync(variantsFile) ? readFileSync(variantsFile, "utf8") : "{}";

const nextConfig: NextConfig = {
  // Fully static export — deployed to Cloudflare Pages (Pages Functions handle forms).
  output: "export",
  turbopack: {
    root: __dirname,
  },
  trailingSlash: true,
  env: {
    IMAGE_VARIANTS: JSON.stringify(JSON.parse(imageVariants)),
  },
  images: {
    // Static export has no image optimizer. lib/imageLoader.ts maps each photo
    // to a WebP variant pre-built at these widths by scripts/build-image-variants.mjs.
    loader: "custom",
    loaderFile: "./lib/imageLoader.ts",
    deviceSizes: [640, 960, 1280, 1920],
    imageSizes: [128, 256, 384],
  },
};

export default nextConfig;
