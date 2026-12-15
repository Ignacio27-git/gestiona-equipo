import type { Metadata } from "next";
import Link from "next/link";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { redirectIfRefused } from "@/app/admin/_guard";
import { failureMessage, noticeForCode } from "@/app/admin/_messages";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { listCoachAccounts } from "@/composition";

export const metadata: Metadata = { title: "Entrenadores · Gestiona Equipo" };

export default async function CoachesPage({ searchParams }: PageProps<"/admin/entrenadores">) {
  const { aviso } = await searchParams;
  const result = redirectIfRefused(await listCoachAccounts());
  if (!result.ok) return <FormMessage error={failureMessage(result.error)} />;

  return (
    <>
      <h1 className="type-headline">Entrenadores</h1>
      <FormMessage notice={noticeForCode(aviso)} />
      <LinkButton href="/admin/entrenadores/nuevo" tone="primary" label="Nuevo entrenador" />
      {result.value.length === 0 ? (
        <section className="flex flex-col gap-1 border-l-4 border-line-strong bg-board-2 px-4 py-3">
          <h2 className="type-title">Todavía no hay entrenadores</h2>
          <p className="type-body text-ink-2">Crea la primera cuenta con el botón de arriba.</p>
        </section>
      ) : (
        <ul className="flex flex-col gap-3">
          {result.value.map((account) => (
            <li key={account.userId}>
              <Link
                href={`/admin/entrenadores/${account.userId}`}
                className="flex min-h-16 flex-col justify-center gap-0.5 rounded-lg border-2 border-ink bg-board px-4 py-2"
              >
                <span className="type-team">{account.displayName}</span>
                <span className="type-body text-ink-2">{account.email}</span>
                {!account.active || account.isAdmin ? (
                  <span className="flex gap-2">
                    {account.isAdmin ? <span className="type-label rounded-badge border-2 border-ink px-1.5">Administrador</span> : null}
                    {account.active ? null : (
                      <span className="type-label rounded-badge border-2 border-dashed border-ink bg-board-2 px-1.5">Desactivado</span>
                    )}
                  </span>
                ) : null}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
