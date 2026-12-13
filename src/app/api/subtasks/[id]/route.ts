import { parseId, readJson, route } from "@/server/http";
import { deleteSubtask, updateSubtask } from "@/server/services/tasks";
import { subtaskUpdateSchema } from "@/lib/validation";

type P = { id: string };

export const PATCH = route<P>(async ({ req, user, params }) =>
  updateSubtask(user.id, parseId(params.id), await readJson(req, subtaskUpdateSchema)),
);

export const DELETE = route<P>(async ({ user, params }) => deleteSubtask(user.id, parseId(params.id)));
