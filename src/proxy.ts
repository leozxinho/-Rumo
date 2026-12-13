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
  // Ícones, logo e manifest precisam ser públicos: o celular os baixa sem sessão ao instalar o app.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|apple-icon.png|logo.svg|icons/|manifest.webmanifest|sw.js).*)"],
};
