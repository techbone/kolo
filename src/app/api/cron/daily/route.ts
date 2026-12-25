import { createHash, timingSafeEqual } from "node:crypto";
import { connection } from "next/server";
import { Unauthorized } from "@/lib/auth/session";
import { env } from "@/lib/env";
import { handler, json } from "@/lib/http";
import { runDaily } from "@/lib/reminders/service";

const digest = (s: string) => createHash("sha256").update(s).digest();

const run = handler(async (request) => {
  const secret = env().CRON_SECRET;
  const given = request.headers.get("authorization") ?? "";
  if (!secret || !timingSafeEqual(digest(given), digest(`Bearer ${secret}`))) throw new Unauthorized("Not allowed");
  return json(await runDaily());
});

/** Called by Vercel Cron (vercel.json) with `Authorization: Bearer $CRON_SECRET`. */
export async function GET(request: Request) {
  await connection(); // never prerender this at build time
  return run(request, undefined);
}
