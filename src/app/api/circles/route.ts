import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { createCircle, listCircles } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";
import { piToUnits } from "@/lib/ledger/amount";
import { CADENCES, MAX_SIZE, MIN_SIZE } from "@/lib/ledger/circle";

const body = z.object({
  name: z.string().trim().min(2, "Give the circle a name").max(40, "Keep the name under 40 characters"),
  amount: z.string().transform((s, ctx) => {
    try {
      const units = piToUnits(s);
      if (units > 0) return units;
    } catch {}
    ctx.addIssue({ code: "custom", message: "Enter an amount in Pi, like 1 or 0.5" });
    return z.NEVER;
  }),
  cadence: z.enum(CADENCES),
  size: z.number().int().min(MIN_SIZE, `At least ${MIN_SIZE} members`).max(MAX_SIZE, `At most ${MAX_SIZE} members`),
});

export const GET = handler(async (request) => json({ circles: await listCircles(await requireUser(request)) }));

export const POST = handler(async (request) => {
  const user = await requireUser(request);
  const { amount, ...rest } = body.parse(await request.json());
  return json({ code: await createCircle(user, { ...rest, amountUnits: amount }) }, 201);
});
