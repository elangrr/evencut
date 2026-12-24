import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import "./globals.css";

// Both fonts are under the SIL Open Font License.
const gabarito = localFont({
  src: "../fonts/gabarito-latin.woff2",
  weight: "400 900",
  variable: "--font-gabarito",
});
const atkinson = localFont({
  src: "../fonts/atkinson-next-latin.woff2",
  weight: "200 800",
  variable: "--font-atkinson",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://evencut.vercel.app"),
  title: { default: "EvenCut: one cuts, the other chooses", template: "%s | EvenCut" },
  description:
    "A shared account for two equal partners. When it's time to part, one names a price and the other sells or buys at it.",
  // The picture is opengraph-image.png in this folder.
  openGraph: { type: "website", siteName: "EvenCut" },
  twitter: { card: "summary_large_image" },
};

export const viewport: Viewport = { themeColor: "#ffc62e" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${gabarito.variable} ${atkinson.variable}`}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
