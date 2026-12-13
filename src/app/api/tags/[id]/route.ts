import { parseId, readJson, route } from "@/server/http";
import { deleteTag, updateTag } from "@/server/services/catalog";
import { tagUpdateSchema } from "@/lib/validation";

type P = { id: string };

export const PATCH = route<P>(async ({ req, user, params }) =>
  updateTag(user.id, parseId(params.id), await readJson(req, tagUpdateSchema)),
);

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteTag(user.id, parseId(params.id));
});
