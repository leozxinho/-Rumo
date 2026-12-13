import { parseId, route } from "@/server/http";
import { duplicateTask } from "@/server/services/tasks";

export const POST = route<{ id: string }>(async ({ user, params }) => {
  const task = await duplicateTask(user.id, parseId(params.id));
  return Response.json(task, { status: 201 });
});
