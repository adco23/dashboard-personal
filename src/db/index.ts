import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

if (!process.env.DATABASE_URL) {
  throw new Error("Falta DATABASE_URL. Conectá Neon desde Vercel o completá .env.local.");
}

export const db = drizzle(neon(process.env.DATABASE_URL), { schema });
