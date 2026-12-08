import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { AuthShell } from "@/components/auth/auth-card";
import { Card } from "@/components/ui/misc";

export const metadata: Metadata = { title: "Account suspended" };

export default function SuspendedPage() {
  return (
    <AuthShell>
      <Card className="p-8 text-center">
        <ShieldAlert className="mx-auto size-12 text-red-500" aria-hidden />
        <h1 className="mt-4 text-xl font-semibold text-neutral-900">Your account is suspended</h1>
        <p className="mt-2 text-sm text-neutral-600">
          You can&apos;t access courses right now. If you think this is a mistake, please contact the course administrator.
        </p>
      </Card>
    </AuthShell>
  );
}
