/** The shell of every team screen. Access is checked by each page and action: layouts do not re-render on navigation. */
export default function TeamLayout({ children }: LayoutProps<"/equipos/[teamId]">) {
  return <main className="mx-auto flex w-full max-w-[560px] flex-1 flex-col gap-6 px-4 py-8">{children}</main>;
}
