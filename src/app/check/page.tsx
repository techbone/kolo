import type { Metadata } from "next";
import { RailsCheck } from "@/components/rails-check";

export const metadata: Metadata = { title: "Payment check · Kolo", robots: { index: false } };

/** Developer page: proves the Pi SDK payment path end to end. Not linked from the app. */
export default function Page() {
  return (
    <div className="pt-4">
      <RailsCheck network={process.env.PI_NETWORK === "mainnet" ? "mainnet" : "testnet"} sandbox={process.env.NEXT_PUBLIC_PI_SANDBOX === "true"} />
    </div>
  );
}
