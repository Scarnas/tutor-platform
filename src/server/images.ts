import sharp from "sharp";

export const PORTRAIT_SIZE = 512;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ACCEPTED_FORMATS = new Set(["jpeg", "png", "webp"]);

export type PortraitError = "too_large" | "not_an_image";

/**
 * Turns an uploaded picture into the one form that is stored and served: a square WebP with
 * the orientation applied and all metadata (camera, location) removed. Anything sharp cannot
 * read as a JPEG, PNG or WebP is refused, whatever its file name claims.
 */
export async function toPortrait(
  input: Uint8Array,
): Promise<{ ok: true; image: Buffer } | { ok: false; error: PortraitError }> {
  if (input.byteLength === 0) return { ok: false, error: "not_an_image" };
  if (input.byteLength > MAX_UPLOAD_BYTES) return { ok: false, error: "too_large" };
  try {
    const source = sharp(input, { limitInputPixels: 40_000_000, failOn: "error" });
    const { format } = await source.metadata();
    if (!format || !ACCEPTED_FORMATS.has(format)) return { ok: false, error: "not_an_image" };
    const image = await source
      .rotate()
      .resize(PORTRAIT_SIZE, PORTRAIT_SIZE, { fit: "cover", position: "attention" })
      .webp({ quality: 80 })
      .toBuffer();
    return { ok: true, image };
  } catch {
    return { ok: false, error: "not_an_image" };
  }
}
