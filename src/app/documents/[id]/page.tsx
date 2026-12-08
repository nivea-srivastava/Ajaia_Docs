import { notFound, redirect } from "next/navigation";
import { DocumentEditor } from "@/components/editor/document-editor";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { getDocumentForUser } from "@/services/documents/document-service";

export const dynamic = "force-dynamic";

interface DocumentPageProps {
  params: Promise<{ id: string }>;
}

export default async function DocumentPage({ params }: DocumentPageProps) {
  if (!hasSupabaseEnv()) {
    redirect("/login?error=supabase_not_configured");
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    redirect("/login");
  }

  const { id } = await params;
  const supabase = await createClient();
  const result = await getDocumentForUser(supabase, user.id, id);

  if (!result.ok) {
    notFound();
  }

  return <DocumentEditor initialDocument={result.data} />;
}
