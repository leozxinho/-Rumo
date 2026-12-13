import { parseId, readJson, route } from "@/server/http";
import { deleteTask, getTask, updateTask } from "@/server/services/tasks";
import { taskUpdateSchema } from "@/lib/validation";

type P = { id: string };

export const GET = route<P>(async ({ user, params }) => getTask(user.id, parseId(params.id)));

export const PATCH = route<P>(async ({ req, user, params }) =>
  updateTask(user.id, parseId(params.id), await readJson(req, taskUpdateSchema)),
);

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteTask(user.id, parseId(params.id));
});
