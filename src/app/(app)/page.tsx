import type { Metadata } from "next";
import { Dashboard } from "@/components/views/dashboard";

export const metadata: Metadata = { title: "Início" };

export default function Page() {
  return <Dashboard />;
}
