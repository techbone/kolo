import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Schibsted_Grotesk } from "next/font/google";
import Script from "next/script";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Kolo — savings circles on Pi",
  description:
    "Run an ajo, esusu, susu or paluwagan on Pi. Every contribution and payout is a Pi transaction anyone can check.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f6f2" },
    { media: "(prefers-color-scheme: dark)", color: "#0e0f0c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} ${schibsted.variable} ${geistMono.variable} h-full`}>
      <body className="min-h-full flex flex-col">
        {/* Pi SDK must be present on every page; Pi Browser does not inject it. */}
        <Script src="https://sdk.minepi.com/pi-sdk.js" strategy="afterInteractive" />
        {children}
      </body>
    </html>
  );
}
