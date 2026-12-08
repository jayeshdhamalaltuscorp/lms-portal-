import type { ReactNode } from "react";
import { LogoMark } from "@/components/layout/logo";

const rules = [
  "Watch the lessons of a level, in any order.",
  "Pass the level test to open the next level.",
  "Your watch time and scores are saved as you go.",
  "Finish every level to earn a certificate.",
];

/**
 * Two-column page used by login, signup, password and suspended pages:
 * the form on the right, a short explanation of how the platform works on
 * the left (hidden on small screens).
 */
export function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-[calc(100vh-4rem)] lg:grid-cols-2">
      <aside className="relative hidden overflow-hidden bg-brand-600 text-white lg:block">
        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <LogoMark inverted className="size-10" />
          <div className="max-w-md">
            <h2 className="text-3xl font-semibold leading-tight tracking-tight xl:text-4xl">
              One level at a time.
            </h2>
            <ol className="mt-10 space-y-5">
              {rules.map((rule, i) => (
                <li key={rule} className="flex gap-4">
                  <span className="mt-0.5 font-mono text-sm text-white/60">{String(i + 1).padStart(2, "0")}</span>
                  <span className="text-white/90">{rule}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="text-sm text-white/60">Free courses. No card needed.</p>
        </div>
        {/* Large faded mark in the corner. */}
        <LogoMark inverted className="pointer-events-none absolute -bottom-16 -right-16 size-80 opacity-10" />
      </aside>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}

export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <AuthShell>
      <div className="mb-8">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-950">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-neutral-600">{subtitle}</p>}
      </div>
      {children}
      {footer && <p className="mt-8 border-t border-neutral-200 pt-6 text-sm text-neutral-600">{footer}</p>}
    </AuthShell>
  );
}

export function GoogleButton({ next }: { next?: string }) {
  const href = `/api/auth/google${next ? `?next=${encodeURIComponent(next)}` : ""}`;
  return (
    <>
      {/* A plain link: the route handler redirects to Google. */}
      <a
        href={href}
        className="flex h-10 w-full items-center justify-center gap-3 rounded-md border border-neutral-300 bg-white text-sm font-medium text-neutral-800 transition-colors hover:border-neutral-400 hover:bg-neutral-50"
      >
        <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
          <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
          <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.44.34-2.1V7.06H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.94l3.66-2.84z" />
          <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.06l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
        </svg>
        Continue with Google
      </a>
      <div className="my-6 flex items-center gap-3 text-xs text-neutral-400">
        <span className="h-px flex-1 bg-neutral-200" /> or with email <span className="h-px flex-1 bg-neutral-200" />
      </div>
    </>
  );
}
