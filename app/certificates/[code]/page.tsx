// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgeCheck } from "lucide-react";
import { LogoMark } from "@/components/layout/logo";
import { PrintButton } from "./certificate";
import { Container } from "@/components/ui/misc";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";

export const metadata: Metadata = { title: "Certificate" };

/**
 * Public, shareable certificate page. Anyone with the code can verify it,
 * so it shows only the learner's name, the course and the date.
 */
export default async function CertificatePage({ params }: PageProps<"/certificates/[code]">) {
  const { code } = await params;
  if (!/^[A-Z0-9]{6,32}$/.test(code)) notFound();

  const { data } = await createAdminClient()
    .from("certificates")
    .select("code, issued_at, profiles(full_name, email), courses(title)")
    .eq("code", code)
    .maybeSingle();
  if (!data) notFound();

  const cert = data as unknown as {
    code: string;
    issued_at: string;
    profiles: { full_name: string; email: string } | null;
    courses: { title: string } | null;
  };
  const name = cert.profiles?.full_name?.trim() || cert.profiles?.email.split("@")[0] || "Learner";

  return (
    <div className="bg-neutral-50/70">
      <Container className="max-w-4xl py-10">
        <div className="no-print mb-6 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
          <p className="inline-flex items-center gap-2 text-sm font-medium text-emerald-700">
            <BadgeCheck className="size-4" aria-hidden /> Verified: this certificate was issued by LearnPath
          </p>
          <PrintButton />
        </div>

        <div className="relative overflow-hidden rounded-lg border border-neutral-200 bg-white px-8 py-12 text-center sm:px-16 sm:py-16">
          <div className="absolute inset-x-0 top-0 h-2 bg-brand-600" aria-hidden />
          <LogoMark className="mx-auto size-10" />
          <p className="mt-6 text-xs font-semibold uppercase tracking-[0.3em] text-neutral-500">Certificate of completion</p>
          <p className="mt-10 text-neutral-500">This certifies that</p>
          <p className="mt-3 font-serif text-4xl font-semibold tracking-tight text-neutral-950 sm:text-5xl">{name}</p>
          <p className="mt-8 text-neutral-500">completed every level and passed every level test of</p>
          <p className="mt-3 text-xl font-semibold tracking-tight text-brand-700 sm:text-2xl">{cert.courses?.title}</p>

          <div className="mt-14 grid gap-6 border-t border-neutral-200 pt-6 text-sm sm:grid-cols-3">
            <div>
              <p className="font-medium text-neutral-950">{formatDate(cert.issued_at)}</p>
              <p className="text-neutral-500">Date issued</p>
            </div>
            <div>
              <p className="font-semibold text-neutral-950">LearnPath</p>
              <p className="text-neutral-500">Issued by</p>
            </div>
            <div>
              <p className="font-mono font-medium text-neutral-950">{cert.code}</p>
              <p className="text-neutral-500">Certificate ID</p>
            </div>
          </div>
        </div>

        <p className="no-print mt-6 text-center text-sm text-neutral-500">
          Anyone can check this certificate by opening this page with its ID.
        </p>
      </Container>
    </div>
  );
}
