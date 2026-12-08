import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { getAuthenticatedUser } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface LoginPageProps {
  searchParams: Promise<{ next?: string; error?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  if (hasSupabaseEnv()) {
    const user = await getAuthenticatedUser();
    if (user) {
      redirect("/dashboard");
    }
  }

  const params = await searchParams;
  const initialError =
    params.error === "supabase_not_configured"
      ? "Supabase environment variables are missing. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to .env.local."
      : params.error === "auth_callback_failed"
        ? "Could not complete authentication. Please try signing in again."
        : undefined;

  return (
    <AuthForm mode="login" nextPath={params.next} initialError={initialError} />
  );
}
