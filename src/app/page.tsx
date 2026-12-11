import { redirect } from "next/navigation";
import { auth, signOut } from "@/auth";
import { Dashboard } from "@/components/Dashboard";
import { loadState } from "@/lib/load-state";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) redirect("/login");

  const state = await loadState(userId);

  async function signOutAction() {
    "use server";
    await signOut({ redirectTo: "/login" });
  }

  return (
    <Dashboard
      initial={state}
      user={{ name: session.user?.name ?? "", email: session.user?.email ?? "", image: session.user?.image ?? null }}
      signOutAction={signOutAction}
    />
  );
}
