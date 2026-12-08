"use client";

import { useActionState } from "react";
import Link from "next/link";
import { FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  loginAction,
  signupAction,
  type AuthActionState,
} from "@/app/(auth)/actions";

interface AuthFormProps {
  mode: "login" | "signup";
  nextPath?: string;
  initialError?: string;
}

const initialState: AuthActionState = {};

export function AuthForm({ mode, nextPath, initialError }: AuthFormProps) {
  const isSignup = mode === "signup";
  const [state, formAction, isPending] = useActionState(
    isSignup ? signupAction : loginAction,
    initialState,
  );

  const errorMessage = state.error ?? initialError;

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 bg-neutral-50">
      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-neutral-900 text-white shadow-sm">
            <FileText className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-neutral-900">
            Ajaia Docs
          </span>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>
              {isSignup ? "Create your account" : "Welcome back"}
            </CardTitle>
            <CardDescription>
              {isSignup
                ? "Sign up to create, edit, and collaborate on documents."
                : "Sign in to access your documents and shared files."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={formAction} className="space-y-4">
              {nextPath && !isSignup ? (
                <input type="hidden" name="next" value={nextPath} />
              ) : null}

              {isSignup ? (
                <div className="space-y-1.5">
                  <Label htmlFor="fullName">Full name</Label>
                  <Input
                    id="fullName"
                    name="fullName"
                    type="text"
                    autoComplete="name"
                    placeholder="Alex Rivera"
                    required
                    minLength={2}
                    disabled={isPending}
                  />
                </div>
              ) : null}

              <div className="space-y-1.5">
                <Label htmlFor="email">Email address</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@company.com"
                  required
                  disabled={isPending}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  placeholder={isSignup ? "Minimum 8 characters" : "••••••••"}
                  required
                  minLength={isSignup ? 8 : 1}
                  disabled={isPending}
                />
              </div>

              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                >
                  {errorMessage}
                </div>
              ) : null}

              {state.message ? (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800"
                >
                  {state.message}
                </div>
              ) : null}

              <Button type="submit" className="w-full" disabled={isPending}>
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {isSignup ? "Creating account..." : "Signing in..."}
                  </>
                ) : isSignup ? (
                  "Create account"
                ) : (
                  "Sign in"
                )}
              </Button>
            </form>

            <div className="mt-5 text-center text-sm text-neutral-500">
              {isSignup ? (
                <>
                  Already have an account?{" "}
                  <Link
                    href="/login"
                    className="font-medium text-neutral-900 hover:underline"
                  >
                    Sign in
                  </Link>
                </>
              ) : (
                <>
                  Don&apos;t have an account?{" "}
                  <Link
                    href="/signup"
                    className="font-medium text-neutral-900 hover:underline"
                  >
                    Create one
                  </Link>
                </>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
