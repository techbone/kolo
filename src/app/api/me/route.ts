import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { linkWallet } from "@/lib/auth/wallet";
import { handler, json } from "@/lib/http";

const body = z.object({ walletAddress: z.string().trim() });

/** Set a wallet address by hand, for when Pi doesn't share one at sign-in. */
export const POST = handler(async (request) => {
  const user = await requireUser(request);
  const { walletAddress } = body.parse(await request.json());
  return json({ wallet: (await linkWallet(user, walletAddress)).walletAddress });
});
