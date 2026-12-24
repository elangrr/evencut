// A typed client for one EvenCut account.
import { Contract, scValToNative } from "@stellar/stellar-sdk/base";
import type { Network, Operation } from "../stellar/network.ts";
import {
  type Args,
  decodeInfo,
  decodeOption,
  encodeArgs,
  type Info,
  type Method,
  type Payment,
  type Pledge,
} from "./abi.ts";

export class EvenCut {
  readonly address: string;
  private readonly contract: Contract;

  constructor(address: string) {
    this.address = address;
    this.contract = new Contract(address);
  }

  /** The operation that calls `method`. Sign and send it as the person it needs. */
  call<M extends Method>(method: M, args: Args<M>): Operation {
    return this.contract.call(method, ...encodeArgs(method, args));
  }

  async info(network: Network): Promise<Info> {
    return decodeInfo(await network.view(this.call("info", {})));
  }

  async owed(network: Network, who: string): Promise<bigint> {
    return scValToNative(await network.view(this.call("owed", { who }))) as bigint;
  }

  async pledgeOf(network: Network, who: string): Promise<Pledge | null> {
    return decodeOption<Pledge>(await network.view(this.call("pledge_of", { who })));
  }

  async payment(network: Network, id: number): Promise<Payment | null> {
    return decodeOption<Payment>(await network.view(this.call("payment", { id })));
  }
}
