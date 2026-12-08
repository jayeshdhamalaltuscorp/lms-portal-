"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { Alert } from "@/components/ui/misc";
import { ApiClientError, apiFetch, errorMessage } from "@/lib/client/api";

export function SignupForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[] | undefined>>({});
  const [loading, setLoading] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "");
    setLoading(true);
    setError("");
    setFieldErrors({});
    try {
      const { needsConfirmation } = await apiFetch<{ needsConfirmation: boolean }>("/api/auth/signup", {
        method: "POST",
        body: { fullName: form.get("fullName"), email, password: form.get("password") },
      });
      if (needsConfirmation) {
        setSentTo(email);
      } else {
        router.push("/dashboard");
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ApiClientError && err.details) setFieldErrors(err.details);
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  if (sentTo) {
    return (
      <div className="text-center">
        <MailCheck className="mx-auto size-12 text-brand-600" aria-hidden />
        <h2 className="mt-4 text-lg font-semibold text-neutral-900">Check your email</h2>
        <p className="mt-2 text-sm text-neutral-600">
          We sent a confirmation link to <strong className="text-neutral-900">{sentTo}</strong>. Click it to activate your
          account, then log in.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {error && <Alert tone="error">{error}</Alert>}
      <Field label="Full name" htmlFor="fullName" error={fieldErrors.fullName?.[0]}>
        <Input id="fullName" name="fullName" autoComplete="name" required placeholder="Priya Sharma" />
      </Field>
      <Field label="Email" htmlFor="email" error={fieldErrors.email?.[0]}>
        <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
      </Field>
      <Field
        label="Password"
        htmlFor="password"
        error={fieldErrors.password?.[0]}
        hint="At least 8 characters, with a letter and a number."
      >
        <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
      </Field>
      <Button type="submit" className="w-full" loading={loading}>
        Create account
      </Button>
    </form>
  );
}
