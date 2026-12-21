import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const pathname = vi.hoisted(() => ({ current: "/equipos/t1" }));
vi.mock("next/navigation", () => ({ usePathname: () => pathname.current }));

import { UpdateHint } from "@/app/_pwa/UpdateHint";

const TEXT = "Nueva versión lista: se aplicará la próxima vez que abras la app.";

beforeEach(() => {
  pathname.current = "/equipos/t1";
  sessionStorage.clear();
});

describe("UpdateHint", () => {
  it("tells the coach the update applies next launch, with the exact copy", () => {
    render(<UpdateHint />);
    expect(screen.getByRole("status")).toHaveTextContent(TEXT);
    expect(screen.getByRole("button", { name: "Entendido" })).toBeInTheDocument();
  });

  it("offers no reload or update action", () => {
    render(<UpdateHint />);
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it.each(["/equipos/t1/partidos/m1/directo", "/equipos/t1/partidos/m1/directo/"])("is hidden on the live console (%s)", (path) => {
    pathname.current = path;
    render(<UpdateHint />);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("is shown on the lineup, which is not the console", () => {
    pathname.current = "/equipos/t1/partidos/m1/alineacion";
    render(<UpdateHint />);
    expect(screen.getByRole("status")).toBeInTheDocument();
  });

  it("«Entendido» hides it for the session, also after a remount", () => {
    const first = render(<UpdateHint />);
    fireEvent.click(screen.getByRole("button", { name: "Entendido" }));
    expect(screen.queryByRole("status")).toBeNull();
    first.unmount();

    render(<UpdateHint />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
