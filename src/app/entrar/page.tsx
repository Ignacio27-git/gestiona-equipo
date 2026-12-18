import type { Metadata } from "next";

import { PurgeOnMount } from "@/app/_pwa/PurgeOnMount";
import { sanitizeNext } from "@/application/access/route-guard";
import { LoginForm } from "@/app/entrar/LoginForm";

export const metadata: Metadata = { title: "Entrar · Gestiona Equipo" };

export default async function LoginPage({ searchParams }: PageProps<"/entrar">) {
  const { next, sesion } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center gap-6 px-4 py-8">
      <PurgeOnMount />
      <header className="flex flex-col gap-1">
        <p className="type-label text-ink-2">Gestiona Equipo</p>
        <h1 className="type-headline">Entrar</h1>
      </header>
      {sesion === "caducada" ? (
        <p role="status" className="type-body border-l-4 border-line-strong bg-board-2 px-3 py-2">
          Tu sesión ha caducado. Vuelve a entrar.
        </p>
      ) : null}
      <LoginForm next={sanitizeNext(next)} />
    </main>
  );
}
