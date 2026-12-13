import type { Metadata } from "next";
import { CompletedView } from "@/components/views/list-views";

export const metadata: Metadata = { title: "Concluídas" };

export default function Page() {
  return <CompletedView />;
}
