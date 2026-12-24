import type { Metadata } from "next";
import Link from "next/link";
import { Cake } from "@/components/cake.tsx";
import { SiteFooter, SiteHeader } from "@/components/site.tsx";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-svh flex-col">
      <SiteHeader />
      <main className="grid grow lg:grid-cols-2">
        <div className="field flex items-center justify-center p-8">
          <Cake cut className="h-[min(38svh,60vw)] lg:h-[min(56svh,34vw)]" />
        </div>
        <div className="grid content-center justify-items-start gap-5 px-5 py-10 sm:px-10 lg:px-16">
          <h1 className="text-4xl sm:text-5xl">There's nothing at this address</h1>
          <p className="max-w-[46ch]">
            Check the link for a typing mistake. If it was for a shared account, its address starts with C and has 56
            letters and digits.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/" className="button">
              Go to the home page
            </Link>
            <Link href="/demo" className="button is-quiet">
              Play the demo
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
