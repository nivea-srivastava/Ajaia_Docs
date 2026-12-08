import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  if (hasSupabaseEnv()) {
    const user = await getAuthenticatedUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  return <AuthForm mode="signup" />;
}
