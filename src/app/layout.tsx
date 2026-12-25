import type { Metadata, Viewport } from "next";
import { Geist_Mono, Inter, Schibsted_Grotesk } from "next/font/google";
import Link from "next/link";
import Script from "next/script";
import { SessionProvider } from "@/components/session";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const schibsted = Schibsted_Grotesk({ variable: "--font-schibsted", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Kolo: savings circles on Pi",
  description:
    "Run an ajo, esusu, susu or paluwagan on Pi. Members pay each other directly, and Kolo checks every payment on the Pi blockchain.",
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
        <SessionProvider sandbox={process.env.NEXT_PUBLIC_PI_SANDBOX === "true"}>
          <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4">
            <header className="flex h-16 items-center justify-between">
              <Link href="/" className="flex h-11 items-center font-display text-xl font-bold tracking-[-0.03em]">
                kolo
              </Link>
              {process.env.PI_NETWORK !== "mainnet" && (
                <span className="rounded-full border border-line px-2.5 py-1 text-xs text-ink-2">Testnet, no real Pi</span>
              )}
            </header>
            <main className="flex-1 pb-12">{children}</main>
            <footer className="flex items-center justify-between border-t border-line text-xs text-ink-3">
              <span>All amounts in Pi</span>
              <Link href="/privacy" className="flex h-11 items-center">Privacy</Link>
            </footer>
          </div>
        </SessionProvider>
      </body>
    </html>
  );
}
