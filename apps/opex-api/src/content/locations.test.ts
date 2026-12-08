import { test } from "node:test";
import assert from "node:assert/strict";
import seed from "@arapoush/schema/generated/seed.json" with { type: "json" };
import { CONTENT_TYPES, validate } from "@arapoush/schema";
import { migrateLocations } from "./seed.ts";

const source = (seed as Record<string, unknown>)["page.contact"] as Record<string, any>;

/** page.contact as it was saved before 2026-12-08: fixed `maps` links and only the office photo. */
function before() {
  const d = structuredClone(source);
  for (const p of d.locations.places) {
    delete p.routes;
    delete p.media;
    delete p.digits;
    p.maps = {
      google: null,
      neshan: p.id === "office" ? "https://nshn.ir/office" : null,
      balad: null,
    };
  }
  d.images.places = d.images.places.filter((x: { id: string }) => x.id === "office");
  return d;
}

test("locations migration: maps become directions buttons (pasted links kept), defaults added, the factory gets its photo", () => {
  const { data, migrated } = migrateLocations("page.contact", before(), source) as { data: Record<string, any>; migrated: string[] };
  assert.ok(migrated.length > 0);
  const [office, factory] = data.locations.places;
  assert.equal(office.maps, undefined);
  assert.deepEqual(
    office.routes.map((r: { app: string; url: string }) => [r.app, r.url]),
    [
      ["google", ""],
      ["neshan", "https://nshn.ir/office"],
      ["balad", ""],
    ],
  );
  assert.equal(factory.media, "mapAndPhoto");
  assert.equal(factory.digits, "latin");
  assert.deepEqual(
    data.images.places.map((x: { id: string }) => x.id),
    ["office", "factory"],
  );
  // The result is valid against the new schema.
  const schema = CONTENT_TYPES.find((t) => t.key === "page.contact")!.schema;
  assert.deepEqual(validate(schema, data).issues, []);
  // Running again changes nothing.
  assert.deepEqual(migrateLocations("page.contact", data, source).migrated, []);
});

test("locations migration leaves an operator's own choices alone", () => {
  const d = structuredClone(source);
  d.locations.places[1].media = "map";
  d.locations.places[1].routes = [{ app: "waze", name: {}, url: "https://waze.com/ul?q=x" }];
  const { migrated } = migrateLocations("page.contact", d, source);
  assert.deepEqual(migrated, []);
});
