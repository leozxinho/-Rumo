import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectDetailView } from "@/components/views/projects";

export const metadata: Metadata = { title: "Projeto" };

export default function Page() {
  return (
    <Suspense>
      <ProjectDetailView />
    </Suspense>
  );
}
