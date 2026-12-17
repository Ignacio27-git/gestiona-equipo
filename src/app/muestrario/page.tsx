import type { Metadata } from "next";

import { ActionButton } from "@/app/_components/action-button/ActionButton";
import { ChoiceField } from "@/app/_components/choice-field/ChoiceField";
import { DeltaBadge } from "@/app/_components/delta-badge/DeltaBadge";
import { FormMessage } from "@/app/_components/form-message/FormMessage";
import { Icon, type IconName } from "@/app/_components/icon/Icon";
import { LimitField } from "@/app/_components/limit-field/LimitField";
import { Magnet } from "@/app/_components/magnet/Magnet";
import { MatchClock } from "@/app/_components/match-clock/MatchClock";
import { NumberField } from "@/app/_components/number-field/NumberField";
import { PlayerRow } from "@/app/_components/player-row/PlayerRow";
import { Scoreboard } from "@/app/_components/scoreboard/Scoreboard";
import { SubstituteButton } from "@/app/_components/substitute-button/SubstituteButton";
import { SwitchField } from "@/app/_components/switch-field/SwitchField";
import { TextField } from "@/app/_components/text-field/TextField";
import { FormationDemo } from "@/app/muestrario/_components/FormationDemo";
import { ThemeScope } from "@/app/muestrario/_components/ThemeScope";
import { BENCH, LONG_NAME, MATCH, PITCH_LINES } from "@/app/muestrario/_fixtures";
import { parseTheme } from "@/app/muestrario/_lib/theme";

export const metadata: Metadata = {
  title: "Muestrario · Gestiona Equipo",
  robots: { index: false, follow: false },
};

const ICONS: IconName[] = ["ball", "swap", "exchange", "pause", "play", "x"];

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="type-title mb-3 border-b-2 border-ink pb-1.5">{title}</h2>
      {children}
    </section>
  );
}

export default async function ShowcasePage({ searchParams }: PageProps<"/muestrario">) {
  const { theme } = await searchParams;
  const rows = [...PITCH_LINES.flat(), ...BENCH].sort((a, b) => a.minutes - b.minutes || a.number - b.number);
  const onPitch = new Set(PITCH_LINES.flat().map((p) => p.number));

  return (
    <ThemeScope initial={parseTheme(theme)}>
      <main>
        <h1 className="type-title mb-1 text-[22px]">Muestrario de componentes</h1>
        <p className="type-body mb-8 text-ink-2">Datos ficticios. Solo para revisar el sistema de diseño.</p>

        <Section title="Reloj y marcador">
          <div className="grid gap-4 lg:grid-cols-2 lg:items-center">
            <MatchClock {...MATCH} running />
            <Scoreboard home={MATCH.home} away={MATCH.away} />
            <MatchClock {...MATCH} running={false} />
          </div>
        </Section>

        <Section title="Acciones">
          <div className="grid max-w-[560px] grid-cols-[1fr_1fr_1.25fr] gap-2">
            <ActionButton tone="magnet" label="Gol" icon="ball" />
            <ActionButton tone="outline" label="Gol rival" />
            <SubstituteButton armed={false} />
          </div>
          <div className="mt-2 grid max-w-[560px] grid-cols-[1fr_1fr_1.25fr] gap-2">
            <ActionButton tone="magnet" label="Gol" icon="ball" disabled />
            <ActionButton tone="outline" label="Gol rival" pressed />
            <SubstituteButton armed />
          </div>
        </Section>

        <Section title="Campo y banquillo">
          <div className="max-w-[560px]">
            <div className="pitch m-1.5 grid gap-2.5 px-2 py-4">
              {PITCH_LINES.map((line, index) => (
                <div key={index} className="flex justify-evenly">
                  {line.map((p) => (
                    <Magnet
                      key={p.number}
                      place="pitch"
                      {...p}
                      selected={p.number === 7}
                      owed={p.owed || p.number === 10}
                    />
                  ))}
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-md bg-board-2 px-1 py-2">
              <h3 className="type-title mb-3 px-2 text-[15px]">
                Banquillo <span className="type-body text-sm font-semibold normal-case tracking-normal text-ink-2">quien menos lleva, primero</span>
              </h3>
              <div className="flex justify-between px-0.5 pt-2">
                {BENCH.map((p) => (
                  <Magnet key={p.number} place="bench" {...p} goalkeeper={p.number === 2} selected={p.number === 5} />
                ))}
              </div>
            </div>
          </div>
        </Section>

        <Section title="Formación en el campo">
          <FormationDemo />
        </Section>

        <Section title="Insignias de diferencia">
          <div className="flex flex-wrap items-center gap-3">
            <DeltaBadge delta={3} owed={false} />
            <DeltaBadge delta={0} owed={false} />
            <DeltaBadge delta={-4} owed={false} />
            <DeltaBadge delta={-5} owed />
          </div>
        </Section>

        <Section title="Minutos">
          <table className="w-full max-w-[560px] border-collapse">
            <thead>
              <tr className="type-label text-left text-ink-2">
                <th className="px-1 pt-2 pb-1 text-right">Nº</th>
                <th className="px-1 pt-2 pb-1">Jugador</th>
                <th className="px-1 pt-2 pb-1 text-right">Min</th>
                <th className="px-1 pt-2 pb-1 text-right">±</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <PlayerRow key={p.number} {...p} place={onPitch.has(p.number) ? "pitch" : "bench"} />
              ))}
              <PlayerRow number={13} name={LONG_NAME} place="bench" minutes={6} delta={-1} owed={false} />
            </tbody>
          </table>
        </Section>

        <Section title="Campos de formulario">
          <div className="flex max-w-[560px] flex-col gap-4">
            <TextField label="Nombre de la equipación" name="kit" defaultValue="Primera equipación" />
            <div className="grid grid-cols-3 gap-2">
              <NumberField label="Dorsal" name="number" defaultValue="7" />
              <NumberField label="Periodos" name="periods" defaultValue="2" />
              <NumberField label="Minutos" name="minutes" defaultValue="30" />
            </div>
            <SwitchField label="Se puede volver a entrar" name="reentry" defaultChecked hint="Quien sale del campo puede volver a jugar." />
            <SwitchField label="Aviso sonoro" name="sound" />
            <LimitField legend="Límite de cambios" name="limit" maxName="limitMax" defaultKind="limited" defaultMax="5" />
            <ChoiceField
              name="position"
              legend="Posición"
              options={[
                { id: "", label: "Sin posición" },
                { id: "GK", label: "Portero" },
                { id: "DEF", label: "Defensa" },
              ]}
            />
            <FormMessage error="Escribe el nombre de la equipación." />
            <FormMessage notice="Guardado." />
          </div>
        </Section>

        <Section title="Iconos">
          <div className="flex gap-4">
            {ICONS.map((name) => (
              <span key={name} className="flex flex-col items-center gap-1">
                <Icon name={name} size={30} />
                <span className="type-label">{name}</span>
              </span>
            ))}
          </div>
        </Section>

        <Section title="Tipografía">
          <div className="grid gap-2">
            <p className="type-display">21:34</p>
            <p className="type-headline">2–1</p>
            <p className="type-magnet-number">10</p>
            <p className="type-magnet-minutes">12&apos;</p>
            <p className="type-title">Banquillo</p>
            <p className="type-action">Cambio</p>
            <p className="type-body">Texto general, filas de tabla y acta.</p>
            <p className="type-name">Álex P.</p>
            <p className="type-label">Campo</p>
          </div>
        </Section>
      </main>
    </ThemeScope>
  );
}
