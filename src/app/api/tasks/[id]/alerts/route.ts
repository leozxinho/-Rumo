import { parseId, readJson, route } from "@/server/http";
import { addAlert } from "@/server/services/tasks";
import { alertCreateSchema } from "@/lib/validation";

export const POST = route<{ id: string }>(async ({ req, user, params }) => {
  const input = await readJson(req, alertCreateSchema);
  return Response.json(await addAlert(user.id, parseId(params.id), input), { status: 201 });
});
