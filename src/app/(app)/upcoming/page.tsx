import type { Metadata } from "next";
import { UpcomingView } from "@/components/views/list-views";

export const metadata: Metadata = { title: "Próximas" };

export default function Page() {
  return <UpcomingView />;
}
