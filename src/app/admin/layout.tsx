import { AdminNav } from "@/app/admin/_components/AdminNav";
import { requireAdmin } from "@/app/admin/_guard";

/**
 * The admin area. The check here keeps the area out of sight for coaches and visitors, but layouts do not
 * re-render on client navigation, so every page and every action also checks on its own.
 */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  await requireAdmin();

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 py-6">
      <AdminNav />
      <main className="flex flex-1 flex-col gap-6">{children}</main>
    </div>
  );
}
