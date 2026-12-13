import type { Metadata } from "next";
import { KanbanView } from "@/components/views/kanban";

export const metadata: Metadata = { title: "Kanban" };

export default function Page() {
  return <KanbanView />;
}
