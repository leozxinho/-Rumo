import { readJson, route } from "@/server/http";
import { updateSettings } from "@/server/services/settings";
import { settingsUpdateSchema } from "@/lib/validation";

export const PATCH = route(async ({ req, user }) => updateSettings(user.id, await readJson(req, settingsUpdateSchema)));
