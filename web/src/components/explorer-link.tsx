import type { ReactNode } from "react";

type Props = { to: { tx: string } | { contract: string }; children: ReactNode };

export function ExplorerLink({ to, children }: Props) {
  const path = "tx" in to ? `tx/${to.tx}` : `contract/${to.contract}`;
  return (
    <a href={`https://stellar.expert/explorer/testnet/${path}`} target="_blank" rel="noreferrer" className="underline">
      {children}
      <span className="sr-only"> (opens the Stellar explorer in a new tab)</span>
    </a>
  );
}
