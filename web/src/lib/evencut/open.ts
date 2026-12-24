import { Address, Operation, StrKey } from "@stellar/stellar-sdk/base";
import { contractAddress } from "../stellar/contract-address.ts";
import { ChainError } from "../stellar/errors.ts";
import { Network, PASSPHRASE, PUBLIC_RPC_URL } from "../stellar/network.ts";
import { type Signer, signed } from "../stellar/signer.ts";
import { encodeArgs } from "./abi.ts";
import { readCurrencyOf } from "./currency.ts";
import { invalid, readCurrency } from "./forms.ts";

type Choices = { wasmHash: string; partner: string; currency: string; days: number };

const DAY_SECONDS = 86_400;

/** Opens an account with the signer as the founder, and returns its address. The founder pays the fee. */
export async function openAccount(founder: Signer, choices: Choices): Promise<string> {
  const { wasmHash, partner, currency, days } = choices;
  if (!StrKey.isValidEd25519PublicKey(partner)) throw invalid("Your partner's address should start with G.");
  if (founder.address === partner) throw invalid("Your partner has to be someone else.");
  const token = readCurrency(currency).contractId(PASSPHRASE);
  const network = new Network(PUBLIC_RPC_URL);
  await readCurrencyOf(network, token).catch((error: unknown) => {
    const missing = error instanceof ChainError && error.code === "refused";
    throw missing ? invalid("That currency can't be used on testnet yet. Check the code and issuer.") : error;
  });

  const salt = crypto.getRandomValues(new Uint8Array(32));
  const operation = Operation.createCustomContract({
    address: new Address(founder.address),
    wasmHash: Uint8Array.from(wasmHash.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)),
    salt,
    constructorArgs: encodeArgs("__constructor", {
      founder: founder.address,
      partner,
      token,
      answer_window: BigInt(days * DAY_SECONDS),
    }),
  });
  await network.submit(await signed(network, founder, operation));
  return contractAddress(founder.address, salt);
}
