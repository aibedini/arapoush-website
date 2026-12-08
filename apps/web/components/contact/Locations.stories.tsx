import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, within } from "storybook/test";
import raw from "@/content/contact.json";
import ps from "@/components/printing/Printing.module.css";
import cs from "./Contact.module.css";
import type { Contact } from "@/lib/contactText";
import Locations from "./Locations";

/**
 * Contact page: head office and factory with a photo and a drawn location plan (or one of them, per
 * place: `media`), and directions buttons for any map apps (`routes`). Neshan and Balad appear once a
 * site has coordinates or a pasted link in OPEX; `digits` shows numbers in Persian digits on the
 * Persian page; `style` switches between `split` and `stacked`.
 */
const contact = raw as unknown as Contact;
const images = [
  { id: "office", image: { src: "/images/contact/office.webp", width: 960, height: 504 } },
  { id: "factory", image: { src: "/images/about/factory/entrance.webp", width: 1000, height: 563 } },
];
const withGeo: Contact["locations"] = {
  ...contact.locations,
  places: contact.locations.places.map((p) => (p.id === "office" ? { ...p, geo: { lat: 35.7566, lng: 51.4395 } } : p)),
};

const meta = {
  title: "Contact/Locations",
  component: Locations,
  args: { c: contact.locations, locale: "fa", images },
  render: (args, { globals }) => (
    <div className={`${ps.page} ${cs.page}`}>
      <Locations {...args} locale={globals.locale ?? args.locale} />
    </div>
  ),
} satisfies Meta<typeof Locations>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Split: Story = {};

export const Stacked: Story = { args: { c: { ...contact.locations, style: "stacked" } } };

/** With coordinates, all three map apps are offered and open at the point. */
export const WithCoordinates: Story = {
  args: { c: withGeo },
  globals: { locale: "en" },
  play: async ({ canvasElement }) => {
    const office = within(within(canvasElement).getByRole("article", { name: "Tehran head office" }));
    await expect(office.getByRole("link", { name: "Neshan" })).toHaveAttribute("href", "https://neshan.org/maps/@35.7566,51.4395,16z,0p");
    await expect(office.getByRole("link", { name: "Balad" })).toHaveAttribute("href", "https://balad.ir/location?latitude=35.7566&longitude=51.4395&zoom=16");
    await expect(office.getByRole("link", { name: "Google Maps" })).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=35.7566%2C51.4395");
  },
};

/** Per place: the office shows only its photo (Persian digits), the factory only the map, with Waze added. */
export const OnePictureAndPersianDigits: Story = {
  args: {
    c: {
      ...contact.locations,
      places: contact.locations.places.map((p) =>
        p.id === "office"
          ? { ...p, media: "photo" as const, digits: "persian" as const }
          : { ...p, media: "map" as const, routes: [...(p.routes ?? []), { app: "waze" as const, name: {}, url: "https://waze.com/ul?q=Qazvin" }] },
      ),
    },
  },
  play: async ({ canvasElement, globals }) => {
    if ((globals.locale ?? "fa") !== "fa") return;
    const c = within(canvasElement);
    const office = within(c.getByRole("article", { name: "دفتر مرکزی تهران" }));
    await expect(office.getByRole("link", { name: "۰۲۱-۲۶۴۲۰۱۲۰" })).toHaveAttribute("href", "tel:+982126420120");
    await expect(office.queryByRole("link", { name: /نقشهٔ موقعیت/ })).toBeNull();
    const factory = within(c.getByRole("article", { name: "کارخانهٔ قزوین" }));
    await expect(factory.queryByRole("img")).toBeNull();
    await expect(factory.getByRole("link", { name: "ویز" })).toHaveAttribute("href", "https://waze.com/ul?q=Qazvin");
  },
};
