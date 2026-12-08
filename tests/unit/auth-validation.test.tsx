import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { loginSchema, signupSchema } from "@/lib/validations/auth";
import { isAuthPath, isProtectedPath } from "@/lib/supabase/proxy";
import { AuthForm } from "@/components/auth/auth-form";

vi.mock("@/app/(auth)/actions", () => ({
  loginAction: vi.fn(),
  signupAction: vi.fn(),
  logoutAction: vi.fn(),
}));

describe("Auth validation schemas", () => {
  it("accepts valid login credentials and trims email", () => {
    const result = loginSchema.safeParse({
      email: "  user@ajaia.com ",
      password: "secret-password",
    });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("user@ajaia.com");
    }
  });

  it("rejects invalid login email and empty password", () => {
    const badEmail = loginSchema.safeParse({
      email: "not-an-email",
      password: "secret",
    });
    expect(badEmail.success).toBe(false);

    const emptyPassword = loginSchema.safeParse({
      email: "user@ajaia.com",
      password: "",
    });
    expect(emptyPassword.success).toBe(false);
  });

  it("validates signup full name and minimum password length", () => {
    const shortPassword = signupSchema.safeParse({
      fullName: "Alex Rivera",
      email: "alex@ajaia.com",
      password: "short",
    });
    expect(shortPassword.success).toBe(false);

    const shortName = signupSchema.safeParse({
      fullName: "A",
      email: "alex@ajaia.com",
      password: "strongpassword123",
    });
    expect(shortName.success).toBe(false);

    const valid = signupSchema.safeParse({
      fullName: "  Alex Rivera  ",
      email: "alex@ajaia.com",
      password: "strongpassword123",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.fullName).toBe("Alex Rivera");
    }
  });
});

describe("Proxy route matching", () => {
  it("identifies protected application routes", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
    expect(isProtectedPath("/dashboard/settings")).toBe(true);
    expect(isProtectedPath("/documents/1234")).toBe(true);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/api/health")).toBe(false);
  });

  it("identifies auth routes", () => {
    expect(isAuthPath("/login")).toBe(true);
    expect(isAuthPath("/signup")).toBe(true);
    expect(isAuthPath("/dashboard")).toBe(false);
  });
});

describe("AuthForm UI", () => {
  it("renders login form with email, password, and signup link", () => {
    render(<AuthForm mode="login" />);
    expect(screen.getByText("Welcome back")).toBeInTheDocument();
    expect(screen.getByLabelText("Email address")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create one" })).toHaveAttribute(
      "href",
      "/signup",
    );
  });

  it("renders signup form with full name and login link", () => {
    render(<AuthForm mode="signup" />);
    expect(screen.getByText("Create your account")).toBeInTheDocument();
    expect(screen.getByLabelText("Full name")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Create account" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
      "href",
      "/login",
    );
  });
});
