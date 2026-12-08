// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, GoogleButton } from "@/components/auth/auth-card";
import { SignupForm } from "./signup";

export const metadata: Metadata = { title: "Sign up" };

export default function SignupPage() {
  return (
    <AuthCard
      title="Create your account"
      subtitle="All courses are free. Start learning in a minute."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-brand-600 hover:text-brand-500">
            Log in
          </Link>
        </>
      }
    >
      <GoogleButton />
      <SignupForm />
    </AuthCard>
  );
}
