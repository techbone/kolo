import { connection } from "next/server";

/** Pi Developer Portal domain verification: serves the key from PI_VALIDATION_KEY. */
export async function GET() {
  await connection();
  const key = process.env.PI_VALIDATION_KEY?.trim();
  if (!key) return new Response("Not configured", { status: 404 });
  return new Response(key, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
