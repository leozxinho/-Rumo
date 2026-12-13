import { parseId, readJson, route } from "@/server/http";
import { deleteCategory, updateCategory } from "@/server/services/catalog";
import { categoryUpdateSchema } from "@/lib/validation";

type P = { id: string };

export const PATCH = route<P>(async ({ req, user, params }) =>
  updateCategory(user.id, parseId(params.id), await readJson(req, categoryUpdateSchema)),
);

export const DELETE = route<P>(async ({ user, params }) => {
  await deleteCategory(user.id, parseId(params.id));
});
