import { z } from "zod";
import { Iso, route } from "../openapi/contract.ts";
import { COMPRESSION } from "./inspect.ts";

export const AssetSchema = z.object({ id: z.string(), url: z.string(), mime: z.string(), bytes: z.number(), width: z.number().nullable(), height: z.number().nullable(), status: z.string(), scan: z.string() }).meta({ id: "Asset" });
const File = z.object({ file: z.string().regex(/^ast_[0-9A-Z]{26}\.\w+$/).describe("ast_….webp | .jpg | .png | .gif | .avif | .svg | .pdf | .ai | .glb (3D models) | .mp4 | .webm | .woff2 | .woff | .ttf | .otf") });
const AssetId = z.object({ id: z.string().regex(/^ast_[0-9A-Z]{26}$/).describe("Asset id (ast_…)") });
const EditBody = z.object({
  crop: z
    .object({ x: z.number().int().min(0), y: z.number().int().min(0), width: z.number().int().min(1), height: z.number().int().min(1) })
    .optional()
    .describe("Pixels of the rotated and flipped image. Omit to keep the whole image."),
  rotate: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]).default(0).describe("Clockwise degrees."),
  flip_h: z.boolean().default(false).describe("Mirror left to right."),
  flip_v: z.boolean().default(false).describe("Mirror top to bottom."),
  name: z.string().trim().min(1).max(200).optional().describe("Library name of the copy (default: the original name with “-edit”)."),
  compress: z.enum(COMPRESSION).default("original").describe("As in uploadMedia; `original` keeps the source format at full quality."),
});
const Bytes = { description: "The file.", contentType: "application/octet-stream" };

const S = "media/routes.ts";
const tags = ["Media"];
export const MEDIA = {
  upload: route({
    id: "uploadMedia",
    method: "POST",
    path: "/v1/manage/media",
    audience: "manage",
    tags,
    summary: "Upload a file to the media library",
    description:
      "One file as multipart/form-data (max 25 MB). Raster images are re-encoded and stripped of metadata, compressed as `compress` asks (default `standard`: WebP 88); SVG and PDF are checked for active content; MP4/WebM videos and web fonts (WOFF2, WOFF, TTF, OTF) are stored as uploaded after a type check; with ClamAV configured every file is scanned. Identical files are de-duplicated.",
    auth: "session",
    role: "operator",
    source: S,
    query: z.object({
      compress: z
        .enum(COMPRESSION)
        .optional()
        .describe("Raster images only. original: the uploaded format at full quality (lossless PNG/WebP/AVIF, JPEG 100), up to 8192 px; standard (default): WebP 88, up to 4096 px; balanced: WebP 82, up to 2560 px; max: WebP 68, up to 1920 px. Transparency is kept."),
    }),
    body: z.object({ file: z.string().meta({ format: "binary" }) }),
    bodyType: "multipart/form-data",
    rateLimit: "60 uploads per hour per IP",
    responses: { 200: { description: "Stored.", schema: AssetSchema } },
    errors: [
      { status: 400, code: "NO_FILE", when: "No file part." },
      { status: 400, code: "TOO_LARGE", when: "Larger than 25 MB." },
      { status: 400, code: "MEDIA_REJECTED", when: "Type not allowed, active content, unreadable, malware, or the scanner is down (`detail` says which)." },
    ],
    audit: ["media.upload", "media.rejected"],
  }),
  list: route({
    id: "listMedia",
    method: "GET",
    path: "/v1/manage/media",
    audience: "manage",
    tags,
    summary: "Media library (60 per page, newest first)",
    auth: "session",
    role: "viewer",
    source: S,
    query: z.object({ q: z.string().max(80).optional().describe("Search in original file names."), cursor: z.string().optional().describe("The last id of the previous page.") }),
    responses: {
      200: {
        description: "Assets.",
        schema: z.array(z.object({ id: z.string(), mime: z.string(), bytes: z.number(), width: z.number().nullable(), height: z.number().nullable(), original_name: z.string(), status: z.string(), scan: z.string().nullable(), public: z.boolean(), created_at: Iso, uploaded_by: z.string().nullable() })),
      },
    },
  }),
  edit: route({
    id: "editMedia",
    method: "POST",
    path: "/v1/manage/media/:id/edit",
    audience: "manage",
    tags,
    summary: "Save an edited copy of an image (crop, rotate, flip)",
    description:
      "Raster images only (JPEG, PNG, WebP, AVIF, GIF; animated images keep their first frame). The transform runs in this order: `rotate` (clockwise), `flip_h`, `flip_v`, then `crop` in pixels of the rotated and flipped image. The original is never changed (an asset id never changes content): the result is stored as a new asset, inspected and scanned like an upload, then compressed as `compress` asks (default `original`: the source format at full quality). An identical result returns the existing asset.",
    auth: "session",
    role: "operator",
    source: S,
    params: AssetId,
    body: EditBody,
    requestExample: { crop: { x: 120, y: 0, width: 1600, height: 900 }, rotate: 0, flip_h: false, name: "hero-16x9.webp", compress: "original" },
    rateLimit: "60 per hour per IP",
    responses: { 200: { description: "The new (or identical existing) asset.", schema: AssetSchema.extend({ original_name: z.string() }) } },
    errors: [
      { status: 404, code: "NOT_FOUND", when: "No such asset, or its file is missing." },
      { status: 400, code: "NOT_EDITABLE", when: "Not a raster image (SVG, PDF, video, font, 3D model)." },
      { status: 400, code: "BAD_CROP", when: "The crop rectangle falls outside the rotated image." },
      { status: 400, code: "MEDIA_REJECTED", when: "The result failed inspection or the scanner is down." },
    ],
    audit: ["media.edit", "media.upload"],
  }),
  rename: route({
    id: "renameMedia",
    method: "PATCH",
    path: "/v1/manage/media/:id",
    audience: "manage",
    tags,
    summary: "Rename an asset in the library",
    description: "Changes only the name shown in the library and used by search. The public URL (`/media/<id>.<ext>`) stays the same.",
    auth: "session",
    role: "operator",
    source: S,
    params: AssetId,
    body: z.object({ name: z.string().trim().min(1).max(200) }),
    requestExample: { name: "cover-tube-white.webp" },
    responses: { 200: { description: "Renamed.", schema: z.object({ id: z.string(), original_name: z.string() }) } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such asset." }],
    audit: ["media.rename"],
  }),
  raw: route({
    id: "getMediaRaw",
    method: "GET",
    path: "/v1/manage/media/:file/raw",
    audience: "manage",
    tags,
    summary: "Any asset, including private and unpublished ones (console only)",
    auth: "session",
    role: "viewer",
    source: S,
    params: File,
    responses: { 200: { ...Bytes, headers: { "Cache-Control": "private, no-store", "Content-Security-Policy": "sandbox" } } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "No such asset." }],
  }),
  public: route({
    id: "getMedia",
    method: "GET",
    path: "/media/:file",
    audience: "ops",
    tags: ["Public files"],
    summary: "A published media file",
    description: "Public once the asset is used in published content and clean. Immutable: an id never changes content. An unpublished clean asset is served (private, no-store) with a signed `pv` from the draft preview delivery, so previews show new uploads before publishing.",
    auth: "none",
    source: S,
    params: File,
    query: z.object({ pv: z.string().max(64).optional().describe("Signed draft-preview token (`<exp>.<sig>`), added by the preview delivery to unpublished media.") }),
    rateLimit: "3000 per minute per IP",
    responses: { 200: { ...Bytes, headers: { "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } } },
    errors: [{ status: 404, code: "NOT_FOUND", when: "Unknown, private or not clean." }],
  }),
};
