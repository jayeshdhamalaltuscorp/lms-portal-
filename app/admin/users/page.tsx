import type { Metadata } from "next";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input, Select } from "@/components/ui/form";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth";
import { ADMIN_PAGE_SIZE } from "@/lib/constants";
import { createAdminClient } from "@/lib/supabase/admin";
import { formatDate } from "@/lib/utils";
import type { ProfileRow } from "@/lib/types";

export const metadata: Metadata = { title: "Users" };

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireAdmin();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const role = params.role === "admin" || params.role === "student" ? params.role : "";
  const page = Math.max(1, Number(params.page) || 1);

  let query = createAdminClient()
    .from("profiles")
    .select("id, email, full_name, role, is_suspended, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range((page - 1) * ADMIN_PAGE_SIZE, page * ADMIN_PAGE_SIZE - 1);
  if (q) {
    const safe = q.replace(/[%_,()\\]/g, " ");
    query = query.or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%`);
  }
  if (role) query = query.eq("role", role);

  const { data, count } = await query;
  const users = (data ?? []) as Array<Pick<ProfileRow, "id" | "email" | "full_name" | "role" | "is_suspended" | "created_at">>;
  const totalPages = Math.max(1, Math.ceil((count ?? 0) / ADMIN_PAGE_SIZE));

  const pageHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (role) sp.set("role", role);
    if (p > 1) sp.set("page", String(p));
    const s = sp.toString();
    return s ? `/admin/users?${s}` : "/admin/users";
  };

  return (
    <>
      <PageHeader title="Users" description={`${count ?? 0} registered users`} />

      <form className="mb-6 flex flex-col gap-3 sm:flex-row" role="search">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-neutral-400" aria-hidden />
          <Input name="q" defaultValue={q} placeholder="Search by name or email…" className="pl-9" aria-label="Search users" />
        </div>
        <Select name="role" defaultValue={role} className="sm:w-40" aria-label="Filter by role">
          <option value="">All roles</option>
          <option value="student">Students</option>
          <option value="admin">Admins</option>
        </Select>
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>

      {users.length === 0 ? (
        <EmptyState title="No users found" description="Try a different search." />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-xs uppercase tracking-wide text-neutral-500">
                <tr>
                  <th scope="col" className="px-4 py-3 font-medium">User</th>
                  <th scope="col" className="px-4 py-3 font-medium">Role</th>
                  <th scope="col" className="px-4 py-3 font-medium">Status</th>
                  <th scope="col" className="px-4 py-3 font-medium">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-neutral-50">
                    <td className="px-4 py-3">
                      <Link href={`/admin/users/${u.id}`} className="font-medium text-neutral-900 hover:text-brand-700">
                        {u.full_name || u.email.split("@")[0]}
                      </Link>
                      <p className="text-xs text-neutral-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={u.role === "admin" ? "brand" : "neutral"} className="capitalize">
                        {u.role}
                      </Badge>
                    </td>
                    <td className="px-4 py-3">
                      {u.is_suspended ? <Badge tone="red">Suspended</Badge> : <Badge tone="green">Active</Badge>}
                    </td>
                    <td className="px-4 py-3 text-neutral-500">{formatDate(u.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {totalPages > 1 && (
        <nav className="mt-6 flex items-center justify-center gap-2" aria-label="Pagination">
          {page > 1 && (
            <Link href={pageHref(page - 1)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm">
              Previous
            </Link>
          )}
          <span className="px-3 text-sm text-neutral-600">
            Page {page} of {totalPages}
          </span>
          {page < totalPages && (
            <Link href={pageHref(page + 1)} className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm">
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
