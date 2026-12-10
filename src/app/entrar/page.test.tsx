import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/entrar/actions", () => ({ loginAction: vi.fn() }));

import LoginPage from "@/app/entrar/page";

async function renderPage(search: Record<string, string | string[] | undefined>) {
  const props = { params: Promise.resolve({}), searchParams: Promise.resolve(search) } as PageProps<"/entrar">;
  return render(await LoginPage(props));
}

describe("login page", () => {
  it("shows the app name and the login form in Spanish", async () => {
    await renderPage({});

    expect(screen.getByRole("heading", { level: 1, name: "Entrar" })).toBeInTheDocument();
    expect(screen.getByText("Gestiona Equipo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
  });

  it("passes a safe next through and neutralizes an unsafe one", async () => {
    const safe = await renderPage({ next: "/admin/equipos" });
    expect(safe.container.querySelector('input[name="next"]')).toHaveValue("/admin/equipos");
    safe.unmount();

    const unsafe = await renderPage({ next: "//evil.example" });
    expect(unsafe.container.querySelector('input[name="next"]')).toHaveValue("/equipos");
  });
});
