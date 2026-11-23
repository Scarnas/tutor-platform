import { z } from "zod";
import { loadPhoto } from "@/features/tutors/photos";
import { getSessionUser } from "@/server/auth/session";

/**
 * Serves a tutor portrait from the database. An approved photo is public and cacheable; one
 * still in review is shown only to its owner and to admins, and is never cached.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) return new Response("Not Found", { status: 404 });

  // The session is only looked up when the photo turns out not to be public.
  const photo = (await loadPhoto(id, null)) ?? (await loadPhoto(id, await getSessionUser()));
  if (!photo) return new Response("Not Found", { status: 404 });
  return new Response(new Uint8Array(photo.image), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(photo.image.byteLength),
      // A replaced photo gets a new address, so a day of caching never shows a stale face
      // for long after a tutor removes theirs.
      "Cache-Control": photo.isPublic ? "public, max-age=86400" : "private, no-store",
    },
  });
}
