import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/dashboard-client";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { listDocumentsForUser } from "@/services/documents/document-service";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  if (!hasSupabaseEnv()) {
    redirect("/login?error=supabase_not_configured");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const supabase = await createClient();
  const [{ data: profile }, docsResult] = await Promise.all([
    supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", user.id)
      .maybeSingle(),
    listDocumentsForUser(supabase, user.id),
  ]);

  const displayName =
    profile?.full_name ||
    (typeof user.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : null) ||
    user.email ||
    "User";

  return (
    <DashboardClient
      initialOwned={docsResult.ok ? docsResult.data.owned : []}
      initialShared={docsResult.ok ? docsResult.data.shared : []}
      userDisplayName={displayName}
      userEmail={profile?.email ?? user.email ?? ""}
      initialLoadError={docsResult.ok ? undefined : docsResult.error}
    />
  );
}
