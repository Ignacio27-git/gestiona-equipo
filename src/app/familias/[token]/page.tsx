import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { FamilyCalendar } from "@/app/familias/[token]/_components/FamilyCalendar";
import { familyCalendarFor } from "@/composition";

// The URL is a bearer link: keep it out of search engines and out of the Referer of anything the page links to (FC-8).
export const metadata: Metadata = {
  title: "Calendario del equipo",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * The public calendar behind a family link. It is rendered per request, never at build time or from a cache, so a
 * revoked link stops working at once (FC-5). Malformed, unknown, rotated and deleted tokens all end in the same 404
 * (FC-4); an outage is not one of them and reaches the error boundary instead.
 */
export default async function FamilyCalendarPage({ params }: PageProps<"/familias/[token]">) {
  await connection();
  const { token } = await params;
  const view = await familyCalendarFor(token);
  if (view === null) notFound();
  return <FamilyCalendar view={view} />;
}
