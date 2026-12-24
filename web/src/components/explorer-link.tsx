import type { ReactNode } from "react";

type Props = {
  to: { tx: string } | { contract: string } | { account: string };
  className?: string;
  children: ReactNode;
};

export function ExplorerLink({ to, className = "underline", children }: Props) {
  const path = Object.entries(to)[0]!.join("/");
  return (
    <a href={`https://stellar.expert/explorer/testnet/${path}`} target="_blank" rel="noreferrer" className={className}>
      {children}
      <span className="sr-only"> (opens the Stellar explorer in a new tab)</span>
    </a>
  );
}
