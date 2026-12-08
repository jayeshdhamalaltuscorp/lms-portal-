import { displayName, getCurrentUser } from "@/lib/auth";
import { HeaderNav } from "./header-nav";
import { Logo } from "./logo";

export async function SiteHeader() {
  const user = await getCurrentUser();

  return (
    <header className="no-print sticky top-0 z-40 border-b border-neutral-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Logo />
        <HeaderNav
          user={
            user && !user.isSuspended
              ? { name: displayName(user), email: user.email, isAdmin: user.role === "admin" }
              : null
          }
        />
      </div>
    </header>
  );
}
