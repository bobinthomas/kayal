"use client";

/**
 * Downscales + re-encodes an uploaded image entirely client-side before it
 * ever hits the network — this site's static export serves images unoptimized
 * (next.config.ts: images.unoptimized), so whatever gets committed here is
 * exactly what ships to visitors.
 */
export async function resizeImageFile(
  file: File,
  maxDimension = 1600,
  quality = 0.82,
): Promise<{ dataBase64: string; contentType: string }> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unsupported");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  // WebP keeps transparency (cutout PNGs stay transparent) and is much smaller
  // than JPEG or PNG at the same quality. A browser that cannot encode WebP
  // returns a PNG blob instead, so the blob's own type is what gets uploaded.
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", quality),
  );
  if (!blob) throw new Error("encode_failed");

  const dataBase64 = await blobToBase64(blob);
  return { dataBase64, contentType: blob.type || "image/png" };
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(",")[1] ?? "");
    };
    reader.onerror = () => reject(reader.error ?? new Error("read_failed"));
    reader.readAsDataURL(blob);
  });
}
