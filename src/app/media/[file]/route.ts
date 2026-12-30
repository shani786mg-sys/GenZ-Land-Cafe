import { findPhoto } from "@/server/media";

type Context = { params: Promise<{ file: string }> };

/** The name is a hash of the contents, so browsers may keep it for good. */
export async function GET(_request: Request, { params }: Context) {
  const id = /^([0-9a-f]{32})\.webp$/.exec((await params).file)?.[1];
  const photo = id ? await findPhoto(id) : null;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(photo.bytes, {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
