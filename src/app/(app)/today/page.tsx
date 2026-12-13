import type { Metadata } from "next";
import { TodayView } from "@/components/views/list-views";

export const metadata: Metadata = { title: "Hoje" };

export default function Page() {
  return <TodayView />;
}
