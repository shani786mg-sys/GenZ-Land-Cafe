import type { Metadata } from "next";
import { AuthCard } from "@/components/admin/auth-card";
import { SetPasswordForm } from "@/components/admin/login-form";

export const metadata: Metadata = { title: "Choose a password", referrer: "no-referrer" };

export default function SetPasswordPage() {
  return (
    <AuthCard title="Choose a password">
      <SetPasswordForm />
    </AuthCard>
  );
}
