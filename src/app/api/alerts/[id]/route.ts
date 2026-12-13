import { parseId, route } from "@/server/http";
import { deleteAlert } from "@/server/services/tasks";

export const DELETE = route<{ id: string }>(async ({ user, params }) => deleteAlert(user.id, parseId(params.id)));
