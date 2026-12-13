"use client";

import { createAuthClient } from "@neon/auth/next";

/** Talks to the same-origin auth proxy at /api/auth. */
export const authClient = createAuthClient();
