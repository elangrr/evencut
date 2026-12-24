"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/shell.tsx";
import { Action, Problem } from "@/components/task-ui.tsx";
import { useTask } from "@/components/use-task.ts";

const DAYS = [1, 7, 30];
const DAY_SECONDS = 86_400;

export function NewAccount({ wasmHash }: { wasmHash: string }) {
  const [partner, setPartner] = useState("");
  const [currency, setCurrency] = useState("");
  const [days, setDays] = useState(7);
  const router = useRouter();
  const opening = useTask(async () => {
    const { openAccount } = await import("@/lib/evencut/open.ts");
    const address = await openAccount({
      wasmHash,
      partner: partner.trim(),
      currency: currency.trim(),
      answerWindow: BigInt(days * DAY_SECONDS),
    });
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
        <p className="text-base text-soft">Staying silent for this long counts as selling.</p>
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
              {count === 1 ? "1 day" : `${count} days`}
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <Action task={opening} busy="Waiting for Freighter and the network">
          Open the account with Freighter
        </Action>
      </div>
      <Problem task={opening} />
    </form>
  );
}
