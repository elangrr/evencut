import type { Metadata } from "next";
import { Shell } from "@/components/site.tsx";
import { config } from "@/lib/server/config.ts";
import { NewAccount } from "./new-account.tsx";

export const metadata: Metadata = { title: "Open an account" };
export const dynamic = "force-dynamic";

export default function NewPage() {
  return (
    <Shell>
      <h1 className="text-4xl sm:text-5xl">Open an account for two</h1>
      <p>
        This is for people with the Varial wallet (formerly Freighter) and a funded testnet account. If you just want to
        see how EvenCut works, the demo needs neither.
      </p>
      <NewAccount wasmHash={config().wasmHash} />
    </Shell>
  );
}
