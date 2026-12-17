import { auth } from "@/auth";
import { createCode, isKey, unauthorized } from "@/lib/movil";

/** Recibe la confirmación de /conectar y vuelve a la app con un código de un solo uso. */
export async function POST(request: Request) {
  // Un formulario alojado en otro sitio no puede autorizar una app en nombre de la persona.
  const origin = request.headers.get("origin");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== request.headers.get("host")) return unauthorized();

  const userId = (await auth())?.user?.id;
  if (!userId) return unauthorized();

  const form = await request.formData().catch(() => null);
  const challenge = form?.get("challenge"), state = form?.get("state");
  if (!isKey(challenge) || !isKey(state)) return Response.json({ error: "Pedido inválido" }, { status: 400 });

  const code = await createCode(userId, challenge);
  return new Response(null, {
    status: 303,
    headers: { Location: "midashboard://conectar?" + new URLSearchParams({ code, state }), "Cache-Control": "no-store" },
  });
}
