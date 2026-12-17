import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import { emailAllowed } from "@/auth";
import { db } from "@/db";
import { mobileDevices as d, users } from "@/db/schema";

/* Vinculación de la app Android (código de un solo uso + PKCE):
   1. la app inventa un "verifier" y abre /conectar?challenge=sha256(verifier) en el navegador;
   2. la persona, ya con sesión de Google, confirma y el navegador vuelve a la app con un código;
   3. la app canjea código + verifier por un token.
   Si otra app interceptara el código, no le serviría sin el verifier. */

const CODE_MS = 2 * 60_000;
const USED_EVERY_MS = 60 * 60_000;

const hash = (s: string) => createHash("sha256").update(s).digest("base64url");
const secret = () => randomBytes(32).toString("base64url");

/** Formato de challenge, state, código, verifier y token: 43 caracteres base64url. */
export const isKey = (v: unknown): v is string => typeof v === "string" && /^[\w-]{43}$/.test(v);

export async function createCode(userId: string, challenge: string) {
  const code = secret();
  await db.batch([
    // Limpia los códigos vencidos que nunca se canjearon.
    db.delete(d).where(and(eq(d.userId, userId), isNull(d.tokenHash), lt(d.codeExpires, new Date()))),
    db.insert(d).values({
      id: crypto.randomUUID(), userId, codeHash: hash(code), challenge, codeExpires: new Date(Date.now() + CODE_MS),
    }),
  ]);
  return code;
}

/** Canjea el código por un token. Es un único UPDATE, así que un código no se puede usar dos veces. */
export async function exchangeCode(code: string, verifier: string) {
  const token = secret();
  const rows = await db.update(d)
    .set({ tokenHash: hash(token), codeHash: null, challenge: null, codeExpires: null, lastUsedAt: new Date() })
    .where(and(
      eq(d.codeHash, hash(code)), eq(d.challenge, hash(verifier)), gt(d.codeExpires, new Date()), isNull(d.tokenHash),
    ))
    .returning({ id: d.id });
  return rows.length ? token : null;
}

/** Usuario del encabezado "Authorization: Bearer …", o null si el token no vale. */
export async function mobileUser(request: Request) {
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!isKey(token)) return null;
  const [row] = await db
    .select({ deviceId: d.id, lastUsedAt: d.lastUsedAt, id: users.id, name: users.name, email: users.email, image: users.image })
    .from(d).innerJoin(users, eq(users.id, d.userId)).where(eq(d.tokenHash, hash(token)));
  if (!row || !emailAllowed(row.email)) return null;
  if (!row.lastUsedAt || Date.now() - row.lastUsedAt.getTime() > USED_EVERY_MS) {
    await db.update(d).set({ lastUsedAt: new Date() }).where(eq(d.id, row.deviceId));
  }
  return row;
}

export const listDevices = (userId: string) =>
  db.select({ id: d.id, createdAt: d.createdAt, lastUsedAt: d.lastUsedAt })
    .from(d).where(and(eq(d.userId, userId), isNotNull(d.tokenHash))).orderBy(d.createdAt);

export const removeDevice = (userId: string, deviceId: string) =>
  db.delete(d).where(and(eq(d.id, deviceId), eq(d.userId, userId)));

export const unauthorized = () =>
  Response.json({ error: "No autorizado" }, { status: 401, headers: { "Cache-Control": "no-store" } });
