import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { redirectIfRefused } from "@/app/admin/_guard";
import { deactivateCoachAction, reactivateCoachAction } from "@/app/admin/entrenadores/actions";
import { ResetPasswordForm } from "@/app/admin/entrenadores/[userId]/ResetPasswordForm";
import { errorForCode, failureMessage, noticeForCode } from "@/app/admin/_messages";
import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { LinkButton } from "@/app/_components/link-button/LinkButton";
import { listCoachAccounts } from "@/composition";

export const metadata: Metadata = { title: "Entrenador · Gestiona Equipo" };

export default async function CoachPage({ params, searchParams }: PageProps<"/admin/entrenadores/[userId]">) {
  const [{ userId }, { aviso, error }] = await Promise.all([params, searchParams]);
  const result = redirectIfRefused(await listCoachAccounts());
  if (!result.ok) return <FormMessage error={failureMessage(result.error)} />;

  const account = result.value.find((candidate) => candidate.userId === userId);
  if (!account) notFound();

  return (
    <>
      <header className="flex flex-col gap-1">
        <h1 className="type-headline">{account.displayName}</h1>
        <p className="type-body text-ink-2">{account.email}</p>
        <p className="flex gap-2">
          {account.isAdmin ? <span className="type-label rounded-badge border-2 border-ink px-1.5">Administrador</span> : null}
          {account.active ? null : (
            <span className="type-label rounded-badge border-2 border-dashed border-ink bg-board-2 px-1.5">Desactivado</span>
          )}
        </p>
      </header>
      <FormMessage error={errorForCode(error)} notice={noticeForCode(aviso)} />

      {account.isAdmin ? (
        <p className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          Las cuentas de administrador no se pueden cambiar desde aquí.
        </p>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="type-title">Contraseña</h2>
            <ResetPasswordForm userId={account.userId} />
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="type-title">Estado de la cuenta</h2>
            {account.active ? (
              <>
                <p className="type-body text-ink-2">
                  Una cuenta desactivada no puede entrar, pero conserva sus datos y sus equipos.
                </p>
                <form action={deactivateCoachAction} className="grid">
                  <input type="hidden" name="userId" value={account.userId} />
                  <ActionButton tone="outline" label="Desactivar cuenta" submit />
                </form>
              </>
            ) : (
              <form action={reactivateCoachAction} className="grid">
                <input type="hidden" name="userId" value={account.userId} />
                <ActionButton tone="primary" label="Reactivar cuenta" submit />
              </form>
            )}
          </section>
        </>
      )}
      <LinkButton href="/admin/entrenadores" tone="outline" label="Volver" />
    </>
  );
}
