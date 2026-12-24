import type { Metadata } from "next";
import { Demo } from "./demo.tsx";

export const metadata: Metadata = {
  title: "Demo",
  description: "Play Ben. Ana names a price for your half of a shop. Sell at it, or buy her half at the same price.",
};

export default function DemoPage() {
  return <Demo />;
}
