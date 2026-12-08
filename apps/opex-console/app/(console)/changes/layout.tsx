import type { Metadata } from "next";

export const metadata: Metadata = { title: "تغییرات" };

export default function ChangesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
