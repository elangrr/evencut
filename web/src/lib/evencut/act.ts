import { DemoError } from "../demo/visitor.ts";
import type { ErrorReply, RelayReply } from "../demo/story.ts";
import { Network, PUBLIC_RPC_URL } from "../stellar/network.ts";
import { type Signer, signed } from "../stellar/signer.ts";
import type { Args, Method } from "./abi.ts";
import { EvenCut } from "./client.ts";

/** Has the signer sign one call to an account, and the site at `origin` pay the fee. Waits for the ledger. */
export async function actOn<M extends Method>(
  origin: string,
  contract: string,
  signer: Signer,
  method: M,
  args: Args<M>,
): Promise<void> {
  const tx = await signed(new Network(PUBLIC_RPC_URL), signer, new EvenCut(contract).call(method, args));
  const response = await fetch(new URL("/api/relay", origin), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ xdr: tx.toXdr() }),
  });
  const reply = (await response.json()) as RelayReply | ErrorReply;
  if (!reply.ok) throw new DemoError(reply);
}
