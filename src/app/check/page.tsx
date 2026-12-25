import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RailsCheck } from "@/components/rails-check";

export const metadata: Metadata = { title: "Payment check · Kolo", robots: { index: false } };

/** Developer page: proves the Pi SDK payment path end to end. Not linked from the app. */
export default function Page() {
  // Pi must approve an app wallet before a Mainnet app can take SDK payments, so this is Testnet only.
  if (process.env.PI_NETWORK === "mainnet") notFound();
  return (
    <div className="pt-4">
      <RailsCheck network="testnet" sandbox={process.env.NEXT_PUBLIC_PI_SANDBOX === "true"} />
    </div>
  );
}
