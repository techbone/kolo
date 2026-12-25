import { requireUser } from "@/lib/auth/session";
import { leaveCircle } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";

export const POST = handler<RouteContext<"/api/circles/[code]/leave">>(async (request, { params }) => {
  await leaveCircle(await requireUser(request), (await params).code);
  return json({ ok: true });
});
