import { readJson, route } from "@/server/http";
import { createTask, listTasks } from "@/server/services/tasks";
import { taskCreateSchema } from "@/lib/validation";

export const GET = route(async ({ user }) => listTasks(user.id));

export const POST = route(async ({ req, user }) => {
  const task = await createTask(user.id, await readJson(req, taskCreateSchema));
  return Response.json(task, { status: 201 });
});
