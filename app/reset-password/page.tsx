import type { Metadata } from "next";
import { AuthCard } from "@/components/auth/auth-card";
import { NewPasswordForm } from "@/components/auth/new-password-form";
import { requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from the password-reset email (the link logs the user in first). */
export default async function ResetPasswordPage() {
  await requireUser("/reset-password");
  return (
    <AuthCard title="Choose a new password">
      <NewPasswordForm redirectTo="/dashboard" submitLabel="Save new password" />
    </AuthCard>
  );
}
