"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut, Menu, Shield, User, X } from "lucide-react";
import { toast } from "sonner";
import { buttonClasses } from "@/components/ui/button";
import { apiFetch, errorMessage } from "@/lib/client/api";
import { cn } from "@/lib/utils";

interface NavUser {
  name: string;
  email: string;
  isAdmin: boolean;
}

export function HeaderNav({ user }: { user: NavUser | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const [openPath, setOpenPath] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  // The mobile menu closes automatically when the route changes.
  const open = openPath === pathname;

  const links = [
    { href: "/courses", label: "Courses" },
    ...(user ? [{ href: "/dashboard", label: "My learning" }] : []),
    ...(user?.isAdmin ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  async function logout() {
    setLoggingOut(true);
    try {
      await apiFetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setLoggingOut(false);
    }
  }

  const initials = user?.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      {/* Desktop */}
      <nav className="hidden h-full items-center gap-6 md:flex" aria-label="Main">
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive(link.href) ? "page" : undefined}
            className={cn(
              "relative flex h-16 items-center text-sm font-medium transition-colors",
              isActive(link.href)
                ? "text-neutral-950 after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-brand-600"
                : "text-neutral-600 hover:text-neutral-950",
            )}
          >
            {link.label}
          </Link>
        ))}
        <div className="flex items-center gap-2 border-l border-neutral-200 pl-5">
          {user ? (
            <>
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-neutral-100"
                title={user.email}
              >
                <span className="flex size-8 items-center justify-center rounded-full bg-neutral-900 text-xs font-semibold text-white">
                  {initials}
                </span>
                <span className="max-w-36 truncate text-sm font-medium text-neutral-800">{user.name}</span>
              </Link>
              <button
                type="button"
                onClick={logout}
                disabled={loggingOut}
                className="rounded-md p-2 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
                aria-label="Log out"
                title="Log out"
              >
                <LogOut className="size-4" />
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={buttonClasses("ghost", "sm")}>
                Log in
              </Link>
              <Link href="/signup" className={buttonClasses("primary", "sm")}>
                Sign up
              </Link>
            </>
          )}
        </div>
      </nav>

      {/* Mobile */}
      <button
        type="button"
        className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 md:hidden"
        onClick={() => setOpenPath(open ? null : pathname)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
      >
        {open ? <X className="size-6" /> : <Menu className="size-6" />}
      </button>

      {open && (
        <div id="mobile-menu" className="absolute inset-x-0 top-16 border-b border-neutral-200 bg-white shadow-lg md:hidden">
          <nav className="flex flex-col gap-1 p-4" aria-label="Mobile">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2.5 text-base font-medium",
                  isActive(link.href) ? "bg-brand-50 text-brand-800" : "text-neutral-700 hover:bg-neutral-100",
                )}
              >
                {link.href === "/admin" && <Shield className="size-4" />}
                {link.label}
              </Link>
            ))}
            <div className="mt-2 border-t border-neutral-200 pt-3">
              {user ? (
                <>
                  <Link href="/profile" className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-neutral-700 hover:bg-neutral-100">
                    <User className="size-4" /> {user.name}
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-neutral-700 hover:bg-neutral-100"
                  >
                    <LogOut className="size-4" /> Log out
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link href="/login" className={buttonClasses("outline", "md")}>
                    Log in
                  </Link>
                  <Link href="/signup" className={buttonClasses("primary", "md")}>
                    Sign up
                  </Link>
                </div>
              )}
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
