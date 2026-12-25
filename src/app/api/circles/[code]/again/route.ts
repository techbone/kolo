import { requireUser } from "@/lib/auth/session";
import { repeatCircle } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";

export const POST = handler<RouteContext<"/api/circles/[code]/again">>(async (request, { params }) => {
  const code = await repeatCircle(await requireUser(request), (await params).code);
  return json({ code }, 201);
});
