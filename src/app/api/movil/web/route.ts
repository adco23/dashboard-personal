import type { NextRequest } from "next/server";
import { encode } from "next-auth/jwt";
import { mobileUser, unauthorized } from "@/lib/movil";

const MAX_AGE = 7 * 24 * 60 * 60;

/** Abre el dashboard dentro de la app: cambia el token por la misma cookie que deja el login web. */
export async function GET(request: NextRequest) {
  const user = await mobileUser(request);
  if (!user) return unauthorized();

  const secure = request.nextUrl.protocol === "https:";
  const name = (secure ? "__Secure-" : "") + "authjs.session-token";
  const value = await encode({
    token: { sub: user.id, uid: user.id, name: user.name, email: user.email, picture: user.image },
    secret: process.env.AUTH_SECRET!, salt: name, maxAge: MAX_AGE,
  });
  const cookie = `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MAX_AGE}` + (secure ? "; Secure" : "");
  return new Response(null, { status: 303, headers: { Location: "/", "Set-Cookie": cookie, "Cache-Control": "no-store" } });
}
