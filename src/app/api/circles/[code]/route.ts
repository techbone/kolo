import { requireUser } from "@/lib/auth/session";
import { getCircle } from "@/lib/circles/service";
import { handler, json } from "@/lib/http";

export const GET = handler<RouteContext<"/api/circles/[code]">>(async (request, { params }) =>
  json({ circle: await getCircle(await requireUser(request), (await params).code) }),
);
