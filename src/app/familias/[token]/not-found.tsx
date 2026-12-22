/** The only answer for every link that cannot be shown. It says nothing about why, and carries no app chrome. */
export default function FamilyLinkNotFound() {
  return (
    <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center gap-3 px-4 py-8">
      <h1 className="type-headline">Enlace no disponible</h1>
      <p className="type-body text-ink-2">Este enlace no existe o ya no está activo. Pide uno nuevo al entrenador del equipo.</p>
    </main>
  );
}
