import { ERRORS } from "../evencut/abi.ts";

export type ChainErrorCode =
  | "bad_seq" // another transaction has this sequence number
  | "expired" // never made it into a ledger, and now it can't
  | "refused" // the contract or the network said no
  | "failed" // reached a ledger and failed there
  | "rejected" // the network would not take the transaction at all
  | "unreachable"; // no answer from the network

/** Codes where nothing happened on the ledger, so building the transaction again is safe. */
const RETRYABLE: ReadonlySet<ChainErrorCode> = new Set(["bad_seq", "expired"]);

export class ChainError extends Error {
  readonly code: ChainErrorCode;
  readonly hash: string | undefined;
  readonly ledger: number | undefined;

  constructor(code: ChainErrorCode, detail: string, at: { hash?: string; ledger?: number } = {}) {
    super(detail);
    this.name = "ChainError";
    this.code = code;
    this.hash = at.hash;
    this.ledger = at.ledger;
  }

  get retryable(): boolean {
    return RETRYABLE.has(this.code);
  }

  /** The contract's own error number, when the contract was the one refusing. */
  get contractError(): number | undefined {
    const match = /Error\(Contract, #(\d+)\)/.exec(this.message);
    return match ? Number(match[1]) : undefined;
  }

  /** A sentence for the visitor. */
  get plain(): string {
    const known = this.contractError === undefined ? undefined : ERRORS[this.contractError];
    if (known) return known.message;
    switch (this.code) {
      case "unreachable":
        return "The Stellar test network isn't answering right now. Try again in a moment.";
      case "bad_seq":
      case "expired":
        return "The test network was too busy to take this. Nothing was moved. Try again.";
      default:
        return "The test network refused this. Nothing was moved.";
    }
  }
}
