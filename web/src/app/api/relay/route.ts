import type { RelayReply } from "@/lib/demo/story.ts";
import { codeHashOf } from "@/lib/stellar/code-hash.ts";
import { config } from "@/lib/server/config.ts";
import { limit } from "@/lib/server/limits.ts";
import { approveRelay } from "@/lib/server/relay-policy.ts";
import { readBody, route } from "@/lib/server/reply.ts";
import { relay } from "@/lib/server/relay.ts";
import { Network } from "@/lib/stellar/network.ts";

export const maxDuration = 120;

export const POST = route(async (request): Promise<Omit<RelayReply, "ok">> => {
  limit(request, "relay");
  const { xdr } = await readBody(request);
  const { sponsor, wasmHash, rpcUrl } = config();
  const network = new Network(rpcUrl);
  const { tx } = await approveRelay(xdr, wasmHash, (contract) => codeHashOf(network, contract));
  return { ...(await relay(network, sponsor, tx)), retries: network.retries };
});
