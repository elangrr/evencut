import Link from "next/link";
import { Cake } from "@/components/cake.tsx";
import { PriceTry } from "@/components/price-try.tsx";

const RULES = [
  {
    title: "While you work together",
    text: "Customers pay into one shared account. Either partner can propose a payment, and it goes out only when the other approves.",
  },
  {
    title: "When one of you wants out",
    text: "They name a price for half of the business and lock up that much money, so the offer is real. The cash in the account is split evenly at the same moment.",
  },
  {
    title: "The other one answers",
    text: "Sell at that price, or buy at that price. If they stay silent until the time runs out, it counts as selling, so nobody can stall. That holds at any price, so agree on a long time to answer.",
  },
  {
    title: "If the buyer is short of money",
    text: "A backer can put in the rest. In return they get a share of the income that arrives in the account, paid first, up to a limit everyone agreed to.",
  },
  {
    title: "The split",
    text: "One transaction names the new owner, ends the other's access and sets aside what each person is owed. They collect it when they like.",
  },
];

export default function Home() {
  return (
    <>
      <main>
        <section className="flex min-h-svh flex-col">
          <div className="field flex min-h-[56svh] grow flex-col">
            <h1 className="grid grid-cols-2 px-5 pt-8 text-[clamp(2.25rem,1rem+5.6vw,6rem)] leading-[0.95] sm:px-10 sm:pt-12">
              <span className="max-w-[4.5em]">One cuts.</span>{" "}
              <span className="max-w-[5em] justify-self-end text-right text-white">The other chooses.</span>
            </h1>
            <div className="relative grow">
              <Cake cut cutsItself className="absolute inset-x-0 top-0 mx-auto h-full max-h-[44rem] w-full lg:-top-[6vw] lg:h-[calc(100%+6vw)]" />
            </div>
          </div>
          <div className="mx-auto grid w-full max-w-6xl items-center gap-5 px-5 py-6 sm:px-10 md:grid-cols-[1fr_auto] md:gap-12 md:py-8">
            <p className="max-w-[60ch] text-lg sm:text-xl">
              EvenCut is a shared account for two equal partners, with a fair way to part. One names a price. The other
              sells their half at it, or buys the first one's half for the same.
            </p>
            <Link href="/demo" className="button md:px-8 md:text-xl">
              Play the demo
            </Link>
          </div>
        </section>

        <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-16 sm:px-10 lg:grid-cols-[5fr_7fr] lg:gap-16 lg:py-28">
          <div>
            <h2 className="text-4xl sm:text-5xl">Two kids, one cake</h2>
            <p className="mt-4 max-w-[48ch]">
              If one child cuts and the other picks a piece, the cut comes out even. A price for half a business works
              the same way when the person naming it doesn't know which side they'll end up on.
            </p>
            <p className="mt-3 max-w-[48ch]">
              Try it. In this example, half the shop is worth 3,000 to Ben, and Ana doesn't know that.
            </p>
          </div>
          <PriceTry />
        </section>

        <section className="mx-auto max-w-6xl px-5 pb-16 sm:px-10 lg:pb-28">
          <h2 className="max-w-[17em] text-4xl sm:text-5xl">For two people running an online business together</h2>
          <div className="mt-6 grid max-w-[68ch] gap-4">
            <p>
              Often they live in different countries, and no bank or court is easy for both to use. Lawyers have a clause
              for the day they part. It's called a shotgun clause, it's a known part of partnership agreements, and it
              works like the cake.
            </p>
            <p>
              On paper, though, somebody has to hold the money and somebody has to hand over access. Whoever goes first
              takes the risk. On Stellar, the payment and the change of control happen in one transaction. Either both
              happen or neither does, so neither partner has to trust the other to go first.
            </p>
            <p>
              The clause also tends to favour the richer partner, who can name a low price knowing the other can't afford
              to buy. That's why EvenCut lets a backer put in the missing money.
            </p>
          </div>
        </section>

        <section id="how" className="scroll-mt-6 bg-ben text-white">
          <div className="mx-auto max-w-6xl px-5 py-16 sm:px-10 lg:py-28">
            <h2 className="text-4xl sm:text-5xl">How the account works</h2>
            <dl className="mt-10 grid gap-8 lg:mt-14">
              {RULES.map(({ title, text }) => (
                <div key={title} className="grid gap-x-12 gap-y-1 border-t-2 border-white/30 pt-5 lg:grid-cols-[2fr_3fr]">
                  <dt className="font-display text-2xl leading-tight font-bold">{title}</dt>
                  <dd className="max-w-[62ch]">{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-5 py-16 sm:px-10 lg:py-28">
          <h2 className="text-4xl sm:text-5xl">What it can't do</h2>
          <div className="mt-6 grid max-w-5xl gap-x-16 gap-y-4 md:grid-cols-2">
            <p>
              It only covers money in this account. A web address, code, stock or a bank account elsewhere needs its own
              agreement.
            </p>
            <p>
              A backer can lose money. They earn only from what arrives in the account, nothing makes customers keep
              paying there, and two owners working together could send the income elsewhere.
            </p>
            <p>
              It trusts the currency it holds. If whoever issues that currency freezes the account, people may not be
              able to collect.
            </p>
            <p>It runs on Stellar's test network with test money. The contract hasn't been audited.</p>
          </div>
          <p className="mt-8">
            Do you have the Freighter wallet and a testnet account?{" "}
            <Link href="/new" className="font-bold underline">
              Open a shared account of your own
            </Link>
            .
          </p>
        </section>
      </main>

      <footer className="field">
        <div className="mx-auto grid max-w-6xl justify-items-center gap-6 px-5 py-14 text-center sm:px-10 lg:py-20">
          <p className="rounded-2xl bg-white px-6 py-4 font-display text-2xl leading-tight font-bold text-balance sm:text-3xl">
            Ana just named her price. You're Ben.
          </p>
          <Link href="/demo" className="button md:px-8 md:text-xl">
            Play the demo
          </Link>
        </div>
      </footer>
    </>
  );
}
