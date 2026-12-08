"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { apiFetch, errorMessage } from "@/lib/client/api";

export function ProfileForm({ fullName, email }: { fullName: string; email: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setLoading(true);
    try {
      await apiFetch("/api/profile", { method: "PATCH", body: { fullName: form.get("fullName") } });
      toast.success("Profile updated.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  async function logoutEverywhere() {
    if (!window.confirm("Log out of all devices, including this one?")) return;
    setLoggingOutAll(true);
    try {
      await apiFetch("/api/auth/logout?scope=global", { method: "POST" });
      router.push("/login");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
      setLoggingOutAll(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email" htmlFor="email">
        <Input id="email" value={email} disabled readOnly />
      </Field>
      <Field label="Full name" htmlFor="fullName">
        <Input id="fullName" name="fullName" defaultValue={fullName} required minLength={2} maxLength={100} autoComplete="name" />
      </Field>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-between">
        <Button type="submit" loading={loading}>
          Save changes
        </Button>
        <Button variant="ghost" onClick={logoutEverywhere} loading={loggingOutAll}>
          Log out of all devices
        </Button>
      </div>
    </form>
  );
}
