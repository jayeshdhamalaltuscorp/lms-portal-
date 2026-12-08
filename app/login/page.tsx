// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import Link from "next/link";
import { AuthCard, GoogleButton } from "@/components/auth/auth-card";
import { LoginForm } from "./login";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" && params.next.startsWith("/") && !params.next.startsWith("//") ? params.next : undefined;
  const error = typeof params.error === "string" ? params.error.slice(0, 200) : undefined;

  return (
    <AuthCard
      title="Welcome back"
      subtitle="Log in to continue learning."
      footer={
        <>
          New here?{" "}
          <Link href="/signup" className="font-medium text-brand-600 hover:text-brand-500">
            Create a free account
          </Link>
        </>
      }
    >
      <GoogleButton next={next} />
      <LoginForm next={next} initialError={error} />
    </AuthCard>
  );
}
