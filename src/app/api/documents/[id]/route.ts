import { NextResponse } from "next/server";
import { createClient, getAuthenticatedUser } from "@/lib/supabase/server";
import { hasSupabaseEnv } from "@/lib/supabase/env";
import {
  getDocumentForUser,
  updateDocumentContent,
  type ServiceErrorCode,
} from "@/services/documents/document-service";
import { autosaveDocumentSchema } from "@/lib/validations/document";

function statusFromErrorCode(code: ServiceErrorCode): number {
  switch (code) {
    case "VALIDATION_ERROR":
      return 400;
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "CONFLICT":
      return 409;
    default:
      return 500;
  }
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const result = await getDocumentForUser(supabase, user.id, id);

  if (!result.ok) {
    return NextResponse.json(
      { error: result.error, code: result.code },
      { status: statusFromErrorCode(result.code) },
    );
  }

  return NextResponse.json({ document: result.data });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  if (!hasSupabaseEnv()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 },
    );
  }

  const user = await getAuthenticatedUser();
  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 },
    );
  }

  let rawText = "";
  try {
    rawText = await request.text();
    if (rawText.length > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Document payload exceeds 2 MB limit.", code: "VALIDATION_ERROR" },
        { status: 413 },
      );
    }
  } catch {
    return NextResponse.json(
      { error: "Failed to read request body.", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  let body: unknown;
  try {
    body = JSON.parse(rawText);
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "VALIDATION_ERROR" },
      { status: 400 },
    );
  }

  const parsed = autosaveDocumentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message ?? "Invalid autosave payload.",
        code: "VALIDATION_ERROR",
      },
      { status: 400 },
    );
  }

  const { id } = await context.params;
  const supabase = await createClient();
  const result = await updateDocumentContent(
    supabase,
    user.id,
    id,
    parsed.data.content,
    parsed.data.expectedVersion,
  );

  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.error,
        code: result.code,
        latestVersion: result.latestVersion,
        updatedAt: result.updatedAt,
      },
      { status: statusFromErrorCode(result.code) },
    );
  }

  return NextResponse.json(result.data);
}
