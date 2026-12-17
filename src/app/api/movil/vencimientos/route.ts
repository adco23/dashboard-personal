import { and, asc, between, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import { budgetItems as b } from "@/db/schema";
import { mobileUser, unauthorized } from "@/lib/movil";

const day = (offset: number) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

/** Costos del presupuesto sin pagar y con vencimiento: desde 60 días atrás hasta 90 adelante. */
export async function GET(request: Request) {
  const user = await mobileUser(request);
  if (!user) return unauthorized();
  const vencimientos = await db
    .select({ id: b.id, concepto: b.concept, categoria: b.category, moneda: b.currency, monto: b.amount, vence: b.due })
    .from(b)
    .where(and(eq(b.userId, user.id), isNull(b.paid), between(b.due, day(-60), day(90))))
    .orderBy(asc(b.due), asc(b.createdAt))
    .limit(100);
  return Response.json({ vencimientos }, { headers: { "Cache-Control": "no-store" } });
}
