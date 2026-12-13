import { route } from "@/server/http";
import { getOrCreateSettings } from "@/server/services/settings";
import { getStats } from "@/server/services/stats";

export const GET = route(async ({ user }) => {
  const settings = await getOrCreateSettings(user.id);
  return getStats(user.id, settings.timezone, settings.weekStartsOn);
});
