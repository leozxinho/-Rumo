import { parseId, readJson, route } from "@/server/http";
import { deleteProject, updateProject } from "@/server/services/catalog";
import { projectUpdateSchema } from "@/lib/validation";

type P = { id: string };

export const PATCH = route<P>(async ({ req, user, params }) =>
  updateProject(user.id, parseId(params.id), await readJson(req, projectUpdateSchema)),
);

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteProject(user.id, parseId(params.id));
});
