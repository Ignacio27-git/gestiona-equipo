"use client";

import { usePathname } from "next/navigation";

import { LinkButton } from "@/app/_components/link-button/LinkButton";

const SECTIONS = [
  { href: "/admin/entrenadores", label: "Entrenadores" },
  { href: "/admin/equipos", label: "Equipos" },
] as const;

/** Section switcher for the admin area, plus the way back to the admin's own teams. */
export function AdminNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Administración" className="grid grid-cols-2 gap-2">
      {SECTIONS.map((section) => (
        <LinkButton
          key={section.href}
          href={section.href}
          tone="outline"
          label={section.label}
          current={pathname === section.href || pathname.startsWith(`${section.href}/`)}
        />
      ))}
      {/* Two sections per row fit 390px; the way back spans the full width below them. */}
      <div className="col-span-2 grid">
        <LinkButton href="/equipos" tone="outline" label="Mis equipos" />
      </div>
    </nav>
  );
}
