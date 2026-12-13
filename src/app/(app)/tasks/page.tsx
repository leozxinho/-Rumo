import type { Metadata } from "next";
import { AllTasksView } from "@/components/views/list-views";

export const metadata: Metadata = { title: "Minhas tarefas" };

export default function Page() {
  return <AllTasksView />;
}
