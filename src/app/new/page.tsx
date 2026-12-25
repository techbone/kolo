import type { Metadata } from "next";
import { NewCircle } from "@/components/new-circle";

export const metadata: Metadata = { title: "Start a circle · Kolo" };

export default function Page() {
  return <NewCircle />;
}
