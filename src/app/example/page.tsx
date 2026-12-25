import type { Metadata } from "next";
import { ExampleLoader } from "@/components/example-loader";

export const metadata: Metadata = {
  title: "Example circle · Kolo",
  description: "Try a savings circle with made-up people. No sign-in and no Pi needed.",
};

export default function Page() {
  return <ExampleLoader />;
}
