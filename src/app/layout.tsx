import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Mio — Compagnon de travail",
  description: "Mio, compagnon de continuité et d'intelligence de travail.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="fr"><body>{children}</body></html>;
}
