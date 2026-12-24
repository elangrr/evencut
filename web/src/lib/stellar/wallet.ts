// Varial (formerly Freighter), for people using their own testnet accounts. The demo never loads this.
// Its library kept the old name, and the renamed wallet still answers it.
import { getNetwork, isConnected, requestAccess, signTransaction, WatchWalletChanges } from "@stellar/freighter-api";
import { DemoError } from "../demo/visitor.ts";
import { PASSPHRASE } from "./network.ts";
import type { Signer } from "./signer.ts";

const problem = (code: string, message: string) => new DemoError({ code, message });

/** Asks Varial who the person is, after checking that it is on testnet. Opens its popup the first time. */
export async function connect(): Promise<Signer> {
  if (!(await isConnected()).isConnected) {
    throw problem(
      "no_wallet",
      "Varial (formerly Freighter) isn't installed in this browser. Get it at varialwallet.com, then reload.",
    );
  }
  // Varial remembers approvals per network, so one given on another network would be wasted.
  if ((await getNetwork()).networkPassphrase !== PASSPHRASE) {
    throw problem("wrong_network", "Varial is on another network. Switch it to Test Net and try again.");
  }
  const { address, error } = await requestAccess();
  if (error || !address) throw problem("declined", "Varial didn't share your address.");
  return signerFor(address);
}

/**
 * Reports the wallet selected in Varial now, and again whenever that changes. It never opens a popup:
 * a wallet that hasn't approved this site is reported as nobody. Returns a function that stops it.
 */
export function follow(changed: (signer: Signer | null, otherNetwork: boolean) => void): () => void {
  const watcher = new WatchWalletChanges(1_000);
  let stopped = false;
  void isConnected().then((wallet) => {
    if (stopped || !wallet.isConnected) return;
    watcher.watch(({ address, networkPassphrase, error }) => {
      if (stopped || error) return;
      const otherNetwork = networkPassphrase !== PASSPHRASE;
      changed(address && !otherNetwork ? signerFor(address) : null, otherNetwork);
    });
  });
  return () => {
    stopped = true;
    watcher.stop();
  };
}

function signerFor(address: string): Signer {
  return {
    address,
    async sign(envelope) {
      const reply = await signTransaction(envelope, { networkPassphrase: PASSPHRASE, address });
      if (reply.error || !reply.signedTxXdr) throw problem("declined", "You didn't sign, so nothing was sent.");
      if (reply.signerAddress !== address) {
        throw problem("wrong_account", "Varial signed with another wallet, so nothing was sent. Check which wallet is selected and try again.");
      }
      return reply.signedTxXdr;
    },
  };
}
