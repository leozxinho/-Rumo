import { route } from "@/server/http";
import { listActivity } from "@/server/services/activity";

export const GET = route(async ({ req, user }) => {
  const url = new URL(req.url);
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 50, 1), 200);
  const before = url.searchParams.get("before");
  return listActivity(user.id, limit, before && !Number.isNaN(Date.parse(before)) ? before : undefined);
});
