import type { Metadata } from "next";
import { ProjectsView } from "@/components/views/projects";

export const metadata: Metadata = { title: "Projetos" };

export default function Page() {
  return <ProjectsView />;
}
