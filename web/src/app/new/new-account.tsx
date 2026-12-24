"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/input.tsx";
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
      className="grid gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        opening.run();
      }}
    >
      <div className="grid divide-y-2 divide-line rounded-2xl bg-white px-4 *:py-6 sm:px-8 sm:*:py-8">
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
          <legend className="float-left w-full font-bold">Time to answer an offer</legend>
          <p className="clear-left text-base text-soft">
            If either of you misses an offer for this long, you have sold your half at whatever price was named, even 1.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:gap-3">
            {DAYS.map((count) => (
              <label key={count} className="flex min-h-12 cursor-pointer items-center justify-center gap-1.5 rounded-lg border-2 border-line px-1 whitespace-nowrap max-sm:text-base transition-colors hover:border-ink has-checked:border-ben has-checked:font-bold">
                <input
                  type="radio"
                  name="days"
                  className="size-4 sm:size-5"
                  checked={days === count}
                  onChange={() => setDays(count)}
                />
                {count} days
              </label>
            ))}
          </div>
        </fieldset>
      </div>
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
