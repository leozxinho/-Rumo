import { route } from "@/server/http";
import { getOrCreateSettings } from "@/server/services/settings";
import type { MeDTO } from "@/lib/types";

export const GET = route(async ({ req, user }): Promise<MeDTO> => {
  const settings = await getOrCreateSettings(user.id, req.headers.get("x-timezone"));
  return { user, settings };
});
