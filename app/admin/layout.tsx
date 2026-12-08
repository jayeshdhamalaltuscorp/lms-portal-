// SSR: runs on the server. It checks the user, loads data and renders HTML; the interactive parts are in the client (.tsx) file next to it.
import type { Metadata } from "next";
import { Container } from "@/components/ui/misc";
import { AdminNav } from "./admin-nav";
import { requireAdmin } from "@/lib/auth";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · LearnPath" } };

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // Every admin page is behind this check (and every admin API route checks again).
  await requireAdmin();

  return (
    <Container className="py-6 lg:py-10">
      <div className="flex flex-col gap-6 lg:flex-row lg:gap-10">
        <aside className="lg:w-52 lg:shrink-0">
          <AdminNav />
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </Container>
  );
}
