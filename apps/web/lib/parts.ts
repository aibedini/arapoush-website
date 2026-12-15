import fallback from "@/content/products/parts.json";
import { entry } from "@/lib/content";

/**
 * The 3D studio's approved parts (`product.parts`), written in OPEX by approving a factory model.
 * Millimetres; a body's `axis` points out of its opening with `anchorMm` at the neck top, a closure's
 * `axis` points from its opening into it with `anchorMm` at its inner ceiling. A shoulder (شانه) sits on
 * the body like a closure and carries its own `neck` (facing away from `axis`) where the closure seats.
 * Call ensureContent() first.
 */
export type Axis = "+Y" | "-Y" | "+X" | "-X" | "+Z" | "-Z";
export type PartRole = "body" | "shoulder" | "closure" | "insert";
export type Part = {
  id: string;
  line: string;
  kind: string;
  role?: PartRole;
  category?: string;
  name?: Record<string, string>;
  src: string;
  axis: Axis;
  anchorMm: [number, number, number];
  neckDiameterMm: number;
  /** Shoulders only: the neck on top, where the closure's anchor meets it. */
  neck?: { anchorMm: [number, number, number]; neckDiameterMm: number };
  sizeMm: number[];
  /** Colour and finish chosen in the studio (absent: the file's own colours). */
  look?: import("@/components/sections/blocks/partScene").PartLook;
};
/**
 * A closure seated on a body in the studio, with an optional shoulder between them (`body` absent: the
 * closure alone, on the drawn tube; a shoulder always comes with a body).
 */
export type Assembly = { id: string; line: string; name: Record<string, string>; body?: string; shoulder?: string; closure: string };
export type PartsLibrary = { lines: { id: string; name: Record<string, string> }[]; parts: Part[]; assemblies: Assembly[] };

export function getParts(): PartsLibrary {
  const e = entry<Partial<PartsLibrary>>("product.parts");
  return { lines: e?.lines ?? fallback.lines, parts: (e?.parts ?? (fallback.parts as Part[])) as Part[], assemblies: (e?.assemblies ?? (fallback.assemblies as Assembly[])) as Assembly[] };
}

export const findPart = (id: string | undefined) => (id ? getParts().parts.find((p) => p.id === id) : undefined);

/**
 * How a part sits: `body` has a neck, `shoulder` sits on a body and carries a neck, `closure` (closures,
 * nozzles, pumps…) sits on a neck, `insert` goes inside.
 */
export const partRole = (p: Pick<Part, "kind" | "role">): PartRole => p.role ?? (p.kind === "body" || p.kind === "shoulder" || p.kind === "insert" ? p.kind : "closure");
