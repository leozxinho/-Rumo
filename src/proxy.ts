import { auth } from "@/server/auth";

/**
 * Protects every page. Signed-out visitors are sent to /auth/sign-in
 * (auth views and /api/auth are public by default in @neon/auth).
 * API routes additionally check the session inside each handler.
 */
export default auth.middleware({
  loginUrl: "/auth/sign-in",
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|manifest.webmanifest).*)"],
};
