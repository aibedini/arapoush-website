import { test } from "node:test";
import assert from "node:assert/strict";
import { mapLinks, placeDigits, telHref, type Place } from "./contactText.ts";

const place = (over: Partial<Place> = {}): Place => ({
  id: "factory",
  name: { fa: "کارخانه", en: "Factory" },
  address: { fa: "قزوین", en: "Qazvin" },
  query: "Caspian Industrial Park, Qazvin",
  postalCode: "",
  phones: ["028-32848035-9"],
  fax: "",
  telegram: "",
  geo: { lat: null, lng: null },
  ...over,
});

test("directions: any map apps in the operator's order; pasted links win, empty ones are built or left out", () => {
  const p = place({
    routes: [
      { app: "balad", name: {}, url: "https://balad.ir/p/abc" },
      { app: "neshan", name: {}, url: "" },
      {
        app: "other",
        name: { fa: "مسیریاب من" },
        url: "https://example.com/route",
      },
      { app: "google", name: { fa: "گوگل" }, url: "" },
      { app: "other", name: { fa: "بدون پیوند" }, url: "" },
      { app: "waze", name: {}, url: "javascript:alert(1)" },
    ],
  });
  assert.deepEqual(mapLinks(p, "fa"), [
    { id: "balad", name: "بلد", href: "https://balad.ir/p/abc" },
    { id: "other", name: "مسیریاب من", href: "https://example.com/route" },
    {
      id: "google",
      name: "گوگل",
      href: "https://www.google.com/maps/search/?api=1&query=Caspian%20Industrial%20Park%2C%20Qazvin",
    },
    {
      id: "waze",
      name: "ویز",
      href: "https://waze.com/ul?q=Caspian%20Industrial%20Park%2C%20Qazvin",
    },
  ]);
});

test("directions: coordinates build Neshan and Balad; entries saved before routes keep their three links", () => {
  const legacy = place({
    geo: { lat: 36.1, lng: 50.2 },
    maps: { google: null, neshan: "https://nshn.ir/x", balad: null },
  });
  assert.deepEqual(
    mapLinks(legacy, "en").map((l) => [l.id, l.href]),
    [
      ["google", "https://www.google.com/maps/search/?api=1&query=36.1%2C50.2"],
      ["neshan", "https://nshn.ir/x"],
      ["balad", "https://balad.ir/location?latitude=36.1&longitude=50.2&zoom=16"],
    ],
  );
});

test("digits: Persian on the Persian page when the place asks; Latin elsewhere; dialling always works", () => {
  assert.equal(placeDigits("021-26420120", { digits: "persian" }, "fa"), "۰۲۱-۲۶۴۲۰۱۲۰");
  assert.equal(placeDigits("021-26420120", { digits: "persian" }, "en"), "021-26420120");
  assert.equal(placeDigits("۰۲۱-۲۶۴۲۰۱۲۰", { digits: "latin" }, "fa"), "021-26420120");
  assert.equal(telHref("۰۲۸-۳۲۸۴۸۰۳۵-۹"), "tel:+982832848035");
});
