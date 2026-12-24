"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/shell.tsx";
import { Action, Problem } from "@/components/task-ui.tsx";
import { useTask } from "@/components/use-task.ts";

const DAYS = [3, 14, 30];

export function NewAccount({ wasmHash }: { wasmHash: string }) {
  const [partner, setPartner] = useState("");
  const [currency, setCurrency] = useState("");
  const [days, setDays] = useState(14);
  const router = useRouter();
  const opening = useTask(async () => {
    const [{ openAccount }, { connect }] = await Promise.all([
      import("@/lib/evencut/open.ts"),
      import("@/lib/stellar/wallet.ts"),
    ]);
    const address = await openAccount(await connect(), { wasmHash, partner: partner.trim(), currency, days });
    router.push(`/a/${address}`);
  });

  return (
    <form
      className="grid gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        opening.run();
      }}
    >
      <Input
        label="Your partner's address"
        hint="Starts with G. They'll need to join before the account can be used."
        value={partner}
        onChange={setPartner}
      />
      <Input
        label="Currency"
        hint="Leave empty for testnet XLM, or enter another Stellar asset as CODE:ISSUER. This can't be changed later."
        value={currency}
        onChange={setCurrency}
      />
      <fieldset>
        <legend className="font-bold">Time to answer an offer</legend>
        <p className="text-base text-soft">
          If either of you misses an offer for this long, you have sold your half at whatever price was named, even 1.
        </p>
        <div className="mt-2 flex flex-wrap gap-x-6">
          {DAYS.map((count) => (
            <label key={count} className="flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="days"
                className="size-5"
                checked={days === count}
                onChange={() => setDays(count)}
              />
              {count} days
            </label>
          ))}
        </div>
      </fieldset>
      <p>
        Money paid in before your partner joins becomes shared when they join. Until then, only you can take it back.
      </p>
      <div>
        <Action task={opening} busy="Waiting for Freighter and the network">
          Open the account with Freighter
        </Action>
      </div>
      <Problem task={opening} />
    </form>
  );
}
