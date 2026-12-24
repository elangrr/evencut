import { StrKey } from "@stellar/stellar-sdk/base";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Shell } from "@/components/shell.tsx";
import { config } from "@/lib/server/config.ts";
import { AccountView } from "./account-view.tsx";

export const metadata: Metadata = { title: "Account" };

export default async function AccountPage({ params }: { params: Promise<{ contract: string }> }) {
  const { contract } = await params;
  if (!StrKey.isValidContract(contract)) notFound();
  return (
    <Shell>
      <AccountView contract={contract} wasmHash={config().wasmHash} />
    </Shell>
  );
}
