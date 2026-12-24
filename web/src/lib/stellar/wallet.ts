// Freighter, for people using their own testnet accounts. The demo never loads this.
import { getNetwork, isConnected, requestAccess, signTransaction } from "@stellar/freighter-api";
import { DemoError } from "../demo/visitor.ts";
import { PASSPHRASE } from "./network.ts";
import type { Signer } from "./signer.ts";

const problem = (code: string, message: string) => new DemoError({ code, message });

/** Asks Freighter who the person is, and checks that it is on testnet. */
export async function connect(): Promise<Signer> {
  if (!(await isConnected()).isConnected) {
    throw problem("no_wallet", "Freighter isn't installed in this browser. Get it at freighter.app, then reload.");
  }
  const { address, error } = await requestAccess();
  if (error || !address) throw problem("declined", "Freighter didn't share your address.");
  if ((await getNetwork()).networkPassphrase !== PASSPHRASE) {
    throw problem("wrong_network", "Freighter is on another network. Switch it to Test Net and try again.");
  }
  return {
    address,
    async sign(envelope) {
      const reply = await signTransaction(envelope, { networkPassphrase: PASSPHRASE, address });
      if (reply.error || !reply.signedTxXdr) throw problem("declined", "You didn't sign, so nothing was sent.");
      if (reply.signerAddress !== address) {
        throw problem("wrong_account", "Freighter signed with another account. Reload the page to switch to it.");
      }
      return reply.signedTxXdr;
    },
  };
}
