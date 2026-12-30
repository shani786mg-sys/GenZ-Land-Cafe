"use client";

/** The server takes 4 MB. This leaves room for hosts with a lower limit. */
const LIMIT = 3.5 * 1024 * 1024;
const MAX_SIDE = 1600;

/**
 * Makes a large photo small enough to upload from a phone. Never crops, and keeps
 * a transparent background. The server checks and re-encodes it again.
 */
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    if (file.size <= LIMIT) return file;
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    // Safari can't write WebP and answers with a large PNG, so JPEG is the fallback.
    for (const type of ["image/webp", "image/jpeg"]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.9));
      if (blob && blob.type === type && blob.size <= LIMIT) return blob;
    }
    return null;
  } catch {
    return null;
  }
}

const stem = (fileName: string) =>
  fileName.toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Catches the easy mistake of picking a file that is named after another item. */
export const namedAfterAnother = (fileName: string, slug: string, slugs: string[]) =>
  stem(fileName) !== slug && slugs.includes(stem(fileName));
