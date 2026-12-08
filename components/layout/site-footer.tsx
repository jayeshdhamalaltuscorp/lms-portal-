import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { Logo } from "./logo";

export async function SiteFooter() {
  const user = await getCurrentUser();

  const columns = [
    {
      title: "Learn",
      links: [
        { href: "/courses", label: "All courses" },
        ...(user ? [{ href: "/dashboard", label: "My learning" }] : []),
      ],
    },
    {
      title: "Account",
      links: user
        ? [
            { href: "/profile", label: "Profile" },
            ...(user.role === "admin" ? [{ href: "/admin", label: "Admin panel" }] : []),
          ]
        : [
            { href: "/login", label: "Log in" },
            { href: "/signup", label: "Create account" },
          ],
    },
  ];

  return (
    <footer className="no-print border-t border-neutral-200 bg-neutral-50">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[2fr_1fr_1fr] lg:px-8">
        <div className="max-w-sm">
          <Logo />
          <p className="mt-3 text-sm leading-relaxed text-neutral-600">
            Courses split into levels. Watch the lessons, pass the level test, and the next level opens.
          </p>
        </div>
        {columns.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-500">{column.title}</h2>
            <ul className="mt-3 space-y-2 text-sm">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href} className="text-neutral-700 hover:text-brand-700">
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t border-neutral-200">
        <p className="mx-auto max-w-7xl px-4 py-5 text-xs text-neutral-500 sm:px-6 lg:px-8">
          © {new Date().getFullYear()} LearnPath
        </p>
      </div>
    </footer>
  );
}
