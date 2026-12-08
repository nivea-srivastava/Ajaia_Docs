"use client";

import { LogOut } from "lucide-react";
import { logoutAction } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";

interface UserMenuProps {
  displayName: string;
  email: string;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function UserMenu({ displayName, email }: UserMenuProps) {
  return (
    <div className="flex items-center justify-between gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50/80 p-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">
          {getInitials(displayName)}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-neutral-900">
            {displayName}
          </p>
          <p className="truncate text-xs text-neutral-500">{email}</p>
        </div>
      </div>

      <form action={logoutAction}>
        <Button
          type="submit"
          variant="ghost"
          size="icon"
          title="Sign out"
          aria-label="Sign out"
          className="h-8 w-8 shrink-0 text-neutral-500 hover:text-neutral-900"
        >
          <LogOut className="h-4 w-4" />
        </Button>
      </form>
    </div>
  );
}
