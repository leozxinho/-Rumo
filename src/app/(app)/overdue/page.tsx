import type { Metadata } from "next";
import { OverdueView } from "@/components/views/list-views";

export const metadata: Metadata = { title: "Atrasadas" };

export default function Page() {
  return <OverdueView />;
}
