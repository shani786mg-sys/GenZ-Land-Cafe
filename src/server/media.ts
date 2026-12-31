import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Admin } from "@/server/authorize";
import { db, type Tx } from "@/server/db";
import { ApiError, readBody } from "@/server/http";

const MAX_BYTES = 4 * 1024 * 1024;
const MIN_SIDE = 400;
const MAX_SIDE = 1600;
const FORMATS = new Set(["jpeg", "png", "webp", "heif"]);

export interface Photo {
  id: string;
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

const refuse = (message: string) => new ApiError(422, "BAD_IMAGE", message);

/**
 * Reads an uploaded photo and re-encodes it, which drops hidden data such as the
 * place it was taken. Never cropped. The file's own contents decide what it is,
 * not its name or the type the browser claims.
 */
export async function readPhoto(request: Request): Promise<Photo> {
  const input = await readBody(request, MAX_BYTES);
  if (input.length === 0) throw refuse("Choose a photo.");
  try {
    const image = sharp(input, { limitInputPixels: 50_000_000 });
    const { format, width, height } = await image.metadata();
    if (!FORMATS.has(format)) throw refuse("Use a JPG, PNG, WebP or AVIF photo.");
    if (Math.min(width, height) < MIN_SIDE)
      throw refuse(`This photo is ${width} × ${height}. Use one at least ${MIN_SIDE} pixels on each side.`);
    const { data, info } = await image
      .rotate()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 86, alphaQuality: 90 })
      .toBuffer({ resolveWithObject: true });
    return {
      id: createHash("sha256").update(data).digest("hex").slice(0, 32),
      bytes: new Uint8Array(data),
      width: info.width,
      height: info.height,
    };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw refuse("That file can't be read as a photo.");
  }
}

export async function savePhoto(tx: Tx, admin: Admin, photo: Photo): Promise<string> {
  await tx.mediaAsset.upsert({
    where: { id: photo.id },
    create: { ...photo, uploadedById: admin.id },
    update: { createdAt: new Date() },
  });
  // Pages cached elsewhere may still show a replaced photo, so it stays a week.
  await tx.$executeRaw`
    DELETE FROM media_assets m WHERE m.created_at < now() - interval '7 days'
      AND NOT EXISTS (SELECT 1 FROM product_images WHERE url = '/media/' || m.id || '.webp')
      AND NOT EXISTS (SELECT 1 FROM categories WHERE image_url = '/media/' || m.id || '.webp')
      AND NOT EXISTS (SELECT 1 FROM deals WHERE image_url = '/media/' || m.id || '.webp')`;
  return `/media/${photo.id}.webp`;
}

export const findPhoto = (id: string) => db().mediaAsset.findUnique({ where: { id } });
