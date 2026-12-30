import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard } from "@/components/admin/auth-card";
import { LoginForm } from "@/components/admin/login-form";
import { homeFor } from "@/lib/admin/nav";
import { currentAdmin } from "@/server/portal";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const admin = await currentAdmin();
  if (admin) redirect(homeFor(admin.role));
  const { next } = await searchParams;
  // Only our own pages, so a link can't send someone elsewhere after signing in.
  // Otherwise back here, which sends each role to where it starts.
  const target = typeof next === "string" && /^\/admin(\/[a-z-]+)*$/.test(next) ? next : "/admin/login";
  return (
    <AuthCard title="Staff sign in">
      <LoginForm next={target} />
    </AuthCard>
  );
}
