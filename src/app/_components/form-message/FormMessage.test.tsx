import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { FormMessage } from "@/app/_components/form-message/FormMessage";

describe("FormMessage", () => {
  it("announces an error as an alert", () => {
    render(<FormMessage error="Escribe el nombre." />);

    expect(screen.getByRole("alert")).toHaveTextContent("Escribe el nombre.");
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("announces a confirmation as a status", () => {
    render(<FormMessage notice="Guardado." />);

    expect(screen.getByRole("status")).toHaveTextContent("Guardado.");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the error when both are given, and nothing when neither is", () => {
    const { container, unmount } = render(<FormMessage error="Mal." notice="Bien." />);
    expect(screen.getByRole("alert")).toHaveTextContent("Mal.");
    expect(screen.queryByText("Bien.")).toBeNull();
    unmount();

    const empty = render(<FormMessage error={null} notice={null} />);
    expect(empty.container).toBeEmptyDOMElement();
    expect(container).toBeDefined();
  });
});
