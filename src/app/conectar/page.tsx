import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, requireUserId } from "@/auth";
import { isKey, listDevices, removeDevice } from "@/lib/movil";

export const dynamic = "force-dynamic";
export const metadata = { title: "Conectar la app Android" };

const fecha = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium", timeZone: "America/Argentina/Buenos_Aires" });

/** La app abre esta pantalla en el navegador para vincularse. Sin parámetros, sirve para desconectar teléfonos. */
export default async function Conectar({ searchParams }: {
  searchParams: Promise<{ challenge?: string; state?: string }>;
}) {
  const { challenge, state } = await searchParams;
  const pedido = isKey(challenge) && isKey(state);
  const session = await auth();
  if (!session?.user?.id) {
    const aca = "/conectar?" + (pedido ? new URLSearchParams({ challenge, state }) : "");
    redirect("/login?" + new URLSearchParams({ volver: aca }));
  }
  const devices = await listDevices(session.user.id);

  async function desconectar(form: FormData) {
    "use server";
    await removeDevice(await requireUserId(), z.uuid().parse(form.get("id")));
    revalidatePath("/conectar");
  }

  return (
    <main className="gate">
      <div className="gate-card">
        <h2>App Android</h2>
        {pedido ? (
          <>
            <p>
              La app va a poder ver y modificar el dashboard de <strong>{session.user.email}</strong>.
              Continuá solo si acabás de abrirla en tu teléfono.
            </p>
            <form action="/api/movil/autorizar" method="post">
              <input type="hidden" name="challenge" value={challenge} />
              <input type="hidden" name="state" value={state} />
              <button className="btn btn-primary" type="submit">Conectar la app</button>
            </form>
          </>
        ) : (
          <p>{devices.length ? "Teléfonos conectados a tu cuenta:" : "No hay teléfonos conectados. Para conectar uno, abrí la app e iniciá sesión."}</p>
        )}
        {!pedido && devices.map((x) => (
          <form key={x.id} action={desconectar} style={{ marginBottom: 12 }}>
            <input type="hidden" name="id" value={x.id} />
            <p style={{ marginBottom: 6 }}>
              Conectado el {fecha.format(x.createdAt)}
              {x.lastUsedAt ? `. Último uso: ${fecha.format(x.lastUsedAt)}` : ""}
            </p>
            <button className="btn" type="submit">Desconectar</button>
          </form>
        ))}
      </div>
    </main>
  );
}
