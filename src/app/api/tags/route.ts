import { readJson, route } from "@/server/http";
import { createTag, listTags } from "@/server/services/catalog";
import { tagSchema } from "@/lib/validation";

export const GET = route(async ({ user }) => listTags(user.id));

export const POST = route(async ({ req, user }) => {
  const created = await createTag(user.id, await readJson(req, tagSchema));
  return Response.json(created, { status: 201 });
});
