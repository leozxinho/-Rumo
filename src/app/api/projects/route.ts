import { readJson, route } from "@/server/http";
import { createProject, listProjects } from "@/server/services/catalog";
import { projectSchema } from "@/lib/validation";

export const GET = route(async ({ user }) => listProjects(user.id));

export const POST = route(async ({ req, user }) => {
  const created = await createProject(user.id, await readJson(req, projectSchema));
  return Response.json(created, { status: 201 });
});
