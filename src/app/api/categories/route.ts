import { readJson, route } from "@/server/http";
import { createCategory, listCategories } from "@/server/services/catalog";
import { categorySchema } from "@/lib/validation";

export const GET = route(async ({ user }) => listCategories(user.id));

export const POST = route(async ({ req, user }) => {
  const created = await createCategory(user.id, await readJson(req, categorySchema));
  return Response.json(created, { status: 201 });
});
