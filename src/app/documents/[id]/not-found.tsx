import Link from "next/link";
import { ArrowLeft, FileX2 } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function DocumentNotFoundPage() {
  return (
    <div className="min-h-screen bg-neutral-50 flex items-center justify-center px-4">
      <div className="max-w-md rounded-2xl border border-neutral-200 bg-white p-8 text-center shadow-xs">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-500">
          <FileX2 className="h-6 w-6" />
        </div>
        <h1 className="text-lg font-semibold text-neutral-900">
          Document unavailable
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          This document does not exist, was deleted, or you do not have
          permission to access it.
        </p>
        <Link href="/dashboard" className="mt-6 inline-block">
          <Button variant="outline">
            <ArrowLeft className="h-4 w-4" />
            Return to Dashboard
          </Button>
        </Link>
      </div>
    </div>
  );
}
