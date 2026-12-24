import { StrKey } from "@stellar/stellar-sdk/base";
import type { StartReply } from "@/lib/demo/story.ts";
import { config } from "@/lib/server/config.ts";
import { limit } from "@/lib/server/limits.ts";
import { readBody, Refusal, route } from "@/lib/server/reply.ts";
import { newSession, sealSession } from "@/lib/server/session.ts";
import { Stage } from "@/lib/server/steps.ts";
import { Network } from "@/lib/stellar/network.ts";

export const maxDuration = 60;

export const POST = route(async (request): Promise<Omit<StartReply, "ok">> => {
  limit(request, "start");
  const { ben } = await readBody(request);
  if (typeof ben !== "string" || !StrKey.isValidEd25519PublicKey(ben)) {
    throw new Refusal("bad_request", "The site didn't send a valid address for you.");
  }
  const settings = config();
  const network = new Network(settings.rpcUrl);
  const { sequence } = await network.call(() => network.rpc.getLatestLedger());
  const session = newSession(ben, sequence);
  const stage = new Stage(settings, session, network);
  return {
    session: sealSession(settings.demoSecret, session),
    setup: (await stage.draftSetup()).toXdr(),
    people: stage.people,
    contract: stage.contract,
    token: settings.token.toString(),
  };
});
