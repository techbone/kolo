import { requireUser } from "@/lib/auth/session";
import { getCircle, startCircle } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";

export const POST = handler<RouteContext<"/api/circles/[code]/start">>(async (request, { params }) => {
  const user = await requireUser(request);
  const { code } = await params;
  await startCircle(user, code);
  return json({ circle: await getCircle(user, code) });
});
