"use client";
// CSR: runs in the browser (forms, buttons, state). The data comes from page.tsx, which renders on the server.

import { useRouter } from "next/navigation";
import { useState } from "react";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form";
import { apiFetch, errorMessage } from "@/lib/client/api";
import type { UserRole } from "@/lib/types";

export function UserActions({ userId, role, isSuspended, isSelf }: { userId: string; role: UserRole; isSuspended: boolean; isSelf: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function update(body: { role?: UserRole; isSuspended?: boolean }, message: string, key: string) {
    setBusy(key);
    try {
      await apiFetch(`/api/admin/users/${userId}`, { method: "PATCH", body });
      toast.success(message);
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(null);
    }
  }

  if (isSelf) {
    return <p className="text-sm text-neutral-500">This is your account. Another admin must change your role or status.</p>;
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
      <div>
        <label htmlFor="role" className="mb-1.5 block text-sm font-medium text-neutral-700">
          Role
        </label>
        <Select
          id="role"
          value={role}
          disabled={busy !== null}
          onChange={(e) => {
            const next = e.target.value as UserRole;
            if (next === "admin" && !window.confirm("Make this user an admin? Admins can edit all courses and users.")) return;
            void update({ role: next }, `Role changed to ${next}.`, "role");
          }}
          className="sm:w-44"
        >
          <option value="student">Student</option>
          <option value="admin">Admin</option>
        </Select>
      </div>
      <Button
        variant={isSuspended ? "outline" : "danger"}
        loading={busy === "suspend"}
        onClick={() => {
          if (!isSuspended && !window.confirm("Suspend this user? They will be logged out and blocked.")) return;
          void update({ isSuspended: !isSuspended }, isSuspended ? "User reactivated." : "User suspended.", "suspend");
        }}
      >
        {isSuspended ? "Reactivate user" : "Suspend user"}
      </Button>
    </div>
  );
}

export function ResetAttemptsButton({ userId, testId }: { userId: string; testId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function reset() {
    if (!window.confirm("Reset this student's attempts for this test? They will get a full set of attempts again.")) return;
    setLoading(true);
    try {
      const { voided } = await apiFetch<{ voided: number }>(`/api/admin/users/${userId}/reset-attempts`, {
        method: "POST",
        body: { testId },
      });
      toast.success(voided ? `Reset ${voided} attempt(s).` : "Nothing to reset.");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button size="sm" variant="outline" onClick={reset} loading={loading}>
      <RotateCcw className="size-3.5" aria-hidden /> Reset attempts
    </Button>
  );
}
