import type { Metadata } from "next";
import { Suspense } from "react";
import { CircleScreen } from "@/components/circle-screen";
import { Loading } from "@/components/ui";

export const metadata: Metadata = {
  title: "Savings circle · Kolo",
  description: "You've been invited to a savings circle on Pi. Open it in Pi Browser to see who's in it.",
};

export default function Page({ params }: PageProps<"/c/[code]">) {
  return (
    <Suspense fallback={<Loading label="Loading circle" />}>
      <Circle params={params} />
    </Suspense>
  );
}

async function Circle({ params }: { params: Promise<{ code: string }> }) {
  return <CircleScreen code={(await params).code} />;
}
