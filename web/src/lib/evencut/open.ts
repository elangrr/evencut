import { Address, Asset, Operation, StrKey } from "@stellar/stellar-sdk/base";
import { DemoError } from "../demo/visitor.ts";
import { contractAddress } from "../stellar/contract-address.ts";
import { Network, PASSPHRASE, PUBLIC_RPC_URL } from "../stellar/network.ts";
import { connect, signed } from "../stellar/wallet.ts";
import { encodeArgs } from "./abi.ts";

type Choices = { wasmHash: string; partner: string; currency: string; answerWindow: bigint };

const invalid = (message: string) => new DemoError({ code: "invalid", message });

function readCurrency(text: string): Asset {
  if (!text) return Asset.native();
  const [code = "", issuer = ""] = text.split(":");
  if (!/^[A-Za-z0-9]{1,12}$/.test(code) || !StrKey.isValidEd25519PublicKey(issuer)) {
    throw invalid("Write the currency as CODE:ISSUER, or leave it empty for XLM.");
  }
  return new Asset(code, issuer);
}

/** Opens an account with Freighter as the founder, and returns its address. */
export async function openAccount({ wasmHash, partner, currency, answerWindow }: Choices): Promise<string> {
  if (!StrKey.isValidEd25519PublicKey(partner)) throw invalid("Your partner's address should start with G.");
  const token = readCurrency(currency).contractId(PASSPHRASE);
  const founder = await connect();
  if (founder === partner) throw invalid("Your partner has to be someone else.");

  const network = new Network(PUBLIC_RPC_URL);
  const salt = crypto.getRandomValues(new Uint8Array(32));
  const operation = Operation.createCustomContract({
    address: new Address(founder),
    wasmHash: Uint8Array.from(wasmHash.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)),
    salt,
    constructorArgs: encodeArgs("__constructor", { founder, partner, token, answer_window: answerWindow }),
  });
  await network.submit(await signed(network, founder, operation));
  return contractAddress(founder, salt);
}
