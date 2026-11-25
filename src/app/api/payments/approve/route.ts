import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { handler, json } from "@/lib/http";
import { approveTestPayment, PaymentRejected } from "@/lib/payments/service";

const body = z.object({ paymentId: z.string().min(1) });

export const POST = handler(async (request) => {
  const user = await requireUser(request);
  const { paymentId } = body.parse(await request.json());
  try {
    return json({ payment: await approveTestPayment(user, paymentId) });
  } catch (error) {
    if (error instanceof PaymentRejected) return json({ error: error.message, problems: error.problems }, 422);
    throw error;
  }
});
