// The menu and footer every page shares, apart from the demo.
import Link from "next/link";
import type { ReactNode } from "react";
import { ExplorerLink } from "./explorer-link.tsx";
import { BUYOUT_ACCOUNT, CODE, doc } from "./links.ts";
import { Logo } from "./logo.tsx";
import { PhoneMenu } from "./phone-menu.tsx";

/** `onField` puts the menu over the yellow and green halves. */
export function SiteHeader({ onField = false }: { onField?: boolean }) {
  const inMenu = "flex min-h-11 items-center rounded-lg px-3 no-underline hover:bg-ground";
  const inBar = "flex min-h-11 items-center underline decoration-transparent hover:decoration-current";
  return (
    <header className={`mx-auto flex w-full max-w-[100rem] items-center justify-between gap-4 px-5 py-2 sm:px-10 lg:py-4 ${onField ? "" : "text-ink"}`}>
      <Logo onYellow={onField} />
      <nav aria-label="Main" className={`hidden items-center gap-7 text-[1.0625rem] lg:flex ${onField ? "text-white" : ""}`}>
        <Links className={inBar} />
        <Link href="/demo" className={`button is-small ${onField ? "is-white" : ""}`}>
          Play the demo
        </Link>
      </nav>
      <PhoneMenu>
        <nav aria-label="Main" className="grid">
          <Links className={inMenu} />
          <Link href="/demo" className="button is-small mt-1">
            Play the demo
          </Link>
        </nav>
      </PhoneMenu>
    </header>
  );
}

function Links({ className }: { className: string }) {
  return (
    <>
      <Link href="/#how" className={className}>
        How it works
      </Link>
      <Link href="/#testing" className={className}>
        Testing
      </Link>
      <a href={CODE} className={className}>
        GitHub
      </a>
    </>
  );
}

export function SiteFooter() {
  const link = "flex min-h-11 items-center underline sm:min-h-9";
  return (
    <footer className="border-t-2 border-line">
      <div className="mx-auto grid max-w-6xl gap-x-16 gap-y-6 px-5 py-10 text-base sm:px-10 md:grid-cols-[1fr_auto] md:py-14">
        <div>
          <Logo />
          <p className="mt-2 text-soft">Testnet only. Not audited.</p>
        </div>
        <ul className="grid grid-cols-2 gap-x-6 sm:gap-x-12">
          <li>
            <a href={CODE} className={link}>
              Code on GitHub
            </a>
          </li>
          <li>
            <a href={doc("CONTRACT")} className={link}>
              Contract rules
            </a>
          </li>
          <li>
            <ExplorerLink to={{ contract: BUYOUT_ACCOUNT }} className={link}>
              Contract on the explorer
            </ExplorerLink>
          </li>
          <li>
            <a href={doc("TESTS")} className={link}>
              Test plan
            </a>
          </li>
          <li>
            <a href={`${CODE}/blob/main/LICENSE`} className={link}>
              MIT licence
            </a>
          </li>
          <li>
            <a href={doc("TESTNET")} className={link}>
              Testnet record
            </a>
          </li>
        </ul>
      </div>
    </footer>
  );
}

/** The frame around the pages that use a real wallet. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="mx-auto grid w-full max-w-3xl grow content-start gap-6 px-5 pt-6 pb-16 sm:px-8 lg:pt-10 lg:pb-24">{children}</main>
      <SiteFooter />
    </div>
  );
}
