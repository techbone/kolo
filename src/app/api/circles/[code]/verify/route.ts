import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { getCircle, verifyContribution } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";

const body = z.object({ round: z.number().int() });

export const POST = handler<RouteContext<"/api/circles/[code]/verify">>(async (request, { params }) => {
  const user = await requireUser(request);
  const { code } = await params;
  const { round } = body.parse(await request.json());
  const verified = await verifyContribution(user, code, round);
  return json({ verified, circle: await getCircle(user, code) });
});
