import "server-only";
import { z } from "zod";
import { UserError } from "@/lib/errors";
import { Unauthorized } from "@/lib/auth/session";
import { ChainUnavailable } from "@/lib/pi/chain";
import { PiApiError } from "@/lib/pi/platform";

/** Wrap a route handler so known failures become clean JSON errors. */
export function handler<C = unknown>(fn: (request: Request, context: C) => Promise<Response>) {
  return async (request: Request, context: C) => {
    try {
      return await fn(request, context);
    } catch (error) {
      if (error instanceof Unauthorized) return json({ error: error.message }, 401);
      if (error instanceof UserError) return json({ error: error.message }, error.status);
      if (error instanceof ChainUnavailable) return json({ error: `${error.message}. Try again shortly.` }, 503);
      if (error instanceof z.ZodError) return json({ error: error.issues[0]?.message ?? "Invalid request" }, 400);
      if (error instanceof PiApiError) {
        console.error(error);
        return json({ error: "Pi API rejected the request", status: error.status }, 502);
      }
      console.error(error);
      return json({ error: "Something went wrong" }, 500);
    }
  };
}

export function json(body: unknown, status = 200) {
  return Response.json(body, { status });
}
