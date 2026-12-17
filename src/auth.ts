import { DrizzleAdapter } from "@auth/drizzle-adapter";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { db } from "@/db";
import { authAccounts, sessions, users, verificationTokens } from "@/db/schema";

/** Correos habilitados (ALLOWED_EMAILS="a@x.com,b@y.com"). Vacío = cualquiera. */
const allowed = (process.env.ALLOWED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

/** ¿Este correo puede entrar? Lo usan el login web y los tokens de la app Android. */
export const emailAllowed = (email: string | null | undefined) =>
  !allowed.length || (!!email && allowed.includes(email.toLowerCase()));

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: DrizzleAdapter(db, {
    usersTable: users,
    accountsTable: authAccounts,
    sessionsTable: sessions,
    verificationTokensTable: verificationTokens,
  }),
  providers: [Google],
  session: { strategy: "jwt" },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ user }) {
      return emailAllowed(user.email);
    },
    jwt({ token, user }) {
      if (user?.id) token.uid = user.id;
      return token;
    },
    session({ session, token }) {
      if (token.uid && session.user) session.user.id = token.uid as string;
      return session;
    },
  },
});

/** Id del usuario de la sesión, o error si no hay sesión. Úsalo en cada acción del servidor. */
export async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new Error("No autorizado");
  return id;
}
