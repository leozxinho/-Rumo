import { parseId, readJson, route } from "@/server/http";
import { addSubtask } from "@/server/services/tasks";
import { subtaskCreateSchema } from "@/lib/validation";

export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const { title } = await readJson(req, subtaskCreateSchema);
  return Response.json(await addSubtask(user.id, parseId(params.id), title), { status: 201 });
});
