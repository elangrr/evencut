import Link from "next/link";
import { Cake } from "@/components/cake.tsx";
import { ExplorerLink } from "@/components/explorer-link.tsx";
import { HowItWorks } from "@/components/how-it-works.tsx";
import { BUYOUT, CODE, doc, UNANSWERED } from "@/components/links.ts";
import { PriceTry } from "@/components/price-try.tsx";
import { SiteFooter, SiteHeader } from "@/components/site.tsx";

const PARTING = [
  {
    question: "Who goes first?",
    paper:
      "Somebody has to hold the money and somebody has to hand over access. Whoever goes first takes the risk.",
    here: "Nobody. The payment and the change of control happen in one transaction on Stellar. Either both happen or neither does, so neither partner has to trust the other to go first.",
  },
  {
    question: "What if one partner is richer?",
    paper:
      "The clause tends to favour them. They can name a low price, knowing the other can't afford to buy.",
    here: "A backer can put in the money the other partner is missing. That's why EvenCut has backers.",
  },
];

const TESTS = [
  { what: "48 contract tests", result: "They include attempts to cheat." },
  { what: "1,000,000 random actions", result: "No money rule was broken." },
  { what: "100 full demo runs on the live site", result: "None failed." },
  {
    what: "A security review by a separate AI model",
    result:
      "What it found was fixed or is listed as a limit. It wasn't a professional audit, and the contract hasn't been audited.",
  },
];

const LIMITS = [
  {
    title: "It only covers money in this account",
    text: "A web address, code, stock or a bank account elsewhere needs its own agreement.",
  },
  {
    title: "A backer can lose money",
    text: "They earn only from what arrives in the account, nothing makes customers keep paying there, and two owners working together could send the income elsewhere.",
  },
  {
    title: "It trusts the currency it holds",
    text: "If whoever issues that currency freezes the account, people may not be able to collect.",
  },
  {
    title: "It hasn't been audited",
    text: "It runs on Stellar's test network with test money.",
  },
];

const WIDTH = "mx-auto max-w-6xl px-5 sm:px-10";
const TITLE = "text-4xl sm:text-5xl";

export default function Home() {
  return (
    <>
      <div className="absolute inset-x-0 top-0 z-20">
        <SiteHeader onField />
      </div>
      <main>
        <div className="flex min-h-svh flex-col">
          <div className="field flex grow flex-col pt-15 lg:min-h-[36rem] lg:pt-19">
            <div className="mx-auto grid w-full max-w-[100rem] grid-cols-2 content-start gap-x-4 px-5 pt-3 sm:px-10 sm:pt-6 lg:pt-10">
              <h1 className="contents text-[clamp(2.125rem,1rem+5vw,5.5rem)] leading-[0.95]">
                <span>One cuts.</span>{" "}
                <span className="col-start-2 row-span-2 row-start-1 max-w-[5em] justify-self-end text-right text-white">
                  The other chooses.
                </span>
              </h1>
              <p className="col-start-1 row-span-2 row-start-2 mt-3 max-w-[15.5em] text-base leading-snug sm:mt-5 lg:text-xl">
                One partner names a price for half the business, and locks up the money.
              </p>
              <p className="col-start-2 row-start-3 mt-3 max-w-[15.5em] justify-self-end text-right text-base leading-snug text-white sm:mt-5 lg:text-xl">
                They sell their half at that price, or buy the other half for the same.
              </p>
            </div>
            <div className="relative min-h-36 grow lg:static">
              <Cake
                cut
                cutsItself
                className="absolute inset-x-0 top-4 mx-auto h-[calc(100%-2rem)] w-full lg:top-36 lg:h-[calc(100%-11rem)] lg:w-[min(36vw,calc(72vw-27rem))]"
              />
            </div>
            <div className="cut-line" />
          </div>
          <div className="mx-auto grid w-full max-w-[100rem] items-center gap-4 px-5 py-4 sm:px-10 lg:grid-cols-[1fr_auto] lg:gap-12 lg:py-6">
            <div>
              <p className="font-display text-xl leading-snug font-bold sm:text-2xl">
                A shared account for two equal partners, with a fair way to part.
              </p>
              <p>Built on Stellar. Running on testnet.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 max-sm:text-base">
              <ExplorerLink to={{ tx: BUYOUT }} className="button is-quiet max-sm:px-3 max-sm:text-base">
                See a finished buyout
              </ExplorerLink>
              <Link href="/demo" className="button max-sm:px-3">
                Play the demo
              </Link>
            </div>
          </div>
        </div>

        <section className={`${WIDTH} grid items-center gap-8 pt-16 pb-16 lg:grid-cols-[5fr_6fr] lg:gap-16 lg:pt-28 lg:pb-24`}>
          <div>
            <h2 className={TITLE}>An unfair price can cost the one who names it</h2>
            <p className="mt-5 max-w-[48ch]">
              Whoever names the price doesn't know if they'll end up buying or selling at it. If it's too low, they can
              be bought out cheaply. If it's too high, they may have to pay it. Two kids share a cake the same way: one
              cuts, the other picks.
            </p>
            <p className="mt-3 max-w-[48ch]">
              Try it. In this example, half the shop is worth 3,000 to Ben, and Ana doesn't know that.
            </p>
          </div>
          <PriceTry />
        </section>

        <section className={`${WIDTH} pb-16 lg:pb-28`}>
          <h2 className={`${TITLE} max-w-[17em]`}>For two people running an online business together</h2>
          <p className="mt-5 max-w-[66ch]">
            Often they live in different countries, and no bank or court is easy for both to use. Lawyers have a clause
            for the day they part. It's called a shotgun clause, it's a known part of partnership agreements, and it
            works like the cake.
          </p>
          <div className="mt-8 grid overflow-hidden rounded-2xl md:grid-cols-2 lg:mt-10">
            <Parting title="Parting on paper" answers="paper" className="bg-white" />
            <Parting title="Parting with EvenCut" answers="here" className="bg-ben text-white" />
          </div>
        </section>

        <HowItWorks />

        <section id="testing" className={`${WIDTH} scroll-mt-4 py-16 lg:py-28`}>
          <h2 className={TITLE}>What has been tested</h2>
          <div className="mt-8 grid gap-x-16 gap-y-10 lg:mt-10 lg:grid-cols-[7fr_4fr]">
            <dl>
              {TESTS.map(({ what, result }) => (
                <div key={what} className="grid gap-x-8 gap-y-1 border-t-2 border-line py-4 sm:grid-cols-2">
                  <dt className="font-display text-xl leading-snug font-bold">{what}</dt>
                  <dd>{result}</dd>
                </div>
              ))}
            </dl>
            <div className="self-start rounded-2xl bg-white p-5 sm:p-7">
              <h3 className="text-2xl">See for yourself</h3>
              <ul className="mt-3 grid">
                <li>
                  <ExplorerLink to={{ tx: BUYOUT }} className={CHECK}>
                    A buyout with a backer
                  </ExplorerLink>
                </li>
                <li>
                  <ExplorerLink to={{ tx: UNANSWERED }} className={CHECK}>
                    An offer nobody answered
                  </ExplorerLink>
                </li>
                <li>
                  <a href={CODE} className={CHECK}>
                    The code
                  </a>
                </li>
                <li>
                  <a href={doc("TESTS")} className={CHECK}>
                    The test plan
                  </a>
                </li>
                <li>
                  <a href={doc("TESTNET")} className={CHECK}>
                    The testnet record
                  </a>
                </li>
                <li>
                  <a href={doc("CONTRACT")} className={CHECK}>
                    The contract's rules
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <section className={`${WIDTH} pb-16 lg:pb-28`}>
          <h2 className={TITLE}>What it can't do</h2>
          <div className="mt-8 grid gap-x-16 md:grid-cols-2 lg:mt-10">
            {LIMITS.map(({ title, text }) => (
              <div key={title} className="border-t-2 border-line pt-4 pb-7">
                <h3 className="text-xl leading-snug tracking-normal">{title}</h3>
                <p className="mt-1 max-w-[52ch]">{text}</p>
              </div>
            ))}
          </div>
          <p className="mt-4">
            Do you have the Varial wallet (formerly Freighter) and a testnet account?{" "}
            <Link href="/new" className="font-bold underline">
              Open a shared account of your own
            </Link>
            .
          </p>
        </section>

        <section className="field">
          <div className="mx-auto grid max-w-6xl justify-items-center gap-6 px-5 py-14 text-center sm:px-10 lg:py-20">
            <h2 className="rounded-2xl bg-white px-6 py-4 text-2xl leading-tight sm:text-3xl">
              Ana just named her price. You're Ben.
            </h2>
            <Link href="/demo" className="button md:px-8 md:text-xl">
              Play the demo
            </Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}

const CHECK = "inline-flex min-h-11 items-center underline";

function Parting({ title, answers, className }: { title: string; answers: "paper" | "here"; className: string }) {
  return (
    <section className={`grid content-start gap-5 p-6 sm:p-9 md:row-span-3 md:grid-rows-subgrid ${className}`}>
      <h3 className="text-2xl sm:text-3xl">{title}</h3>
      {PARTING.map((row) => (
        <div key={row.question}>
          <h4 className="font-bold">{row.question}</h4>
          <p className="mt-1 max-w-[46ch]">{row[answers]}</p>
        </div>
      ))}
    </section>
  );
}
