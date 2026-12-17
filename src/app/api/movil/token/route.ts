import { exchangeCode, isKey, mobileUser, removeDevice, unauthorized } from "@/lib/movil";

/** Canjea el código de la vinculación por el token de la app. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (!isKey(body?.code) || !isKey(body?.verifier)) {
    return Response.json({ error: "Pedido inválido" }, { status: 400 });
  }
  const token = await exchangeCode(body.code, body.verifier);
  return token ? Response.json({ token }, { headers: { "Cache-Control": "no-store" } }) : unauthorized();
}

/** Cierra la sesión de la app: el token deja de servir. */
export async function DELETE(request: Request) {
  const user = await mobileUser(request);
  if (!user) return unauthorized();
  await removeDevice(user.id, user.deviceId);
  return new Response(null, { status: 204 });
}
