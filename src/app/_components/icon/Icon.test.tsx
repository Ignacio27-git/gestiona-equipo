import { render } from "@testing-library/react";
import { describe, expect, test } from "vitest";

import { Icon, type IconName } from "@/app/_components/icon/Icon";

const NAMES: IconName[] = ["ball", "swap", "exchange", "pause", "play", "x"];

describe("Icon", () => {
  test.each(NAMES)("%s is decorative: hidden from assistive tech and not focusable", (name) => {
    const { container } = render(<Icon name={name} />);
    const svg = container.querySelector("svg");

    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("focusable", "false");
    expect(svg?.children.length).toBeGreaterThan(0);
  });

  test("each icon draws different geometry", () => {
    const markup = NAMES.map((name) => render(<Icon name={name} />).container.innerHTML);
    expect(new Set(markup).size).toBe(NAMES.length);
  });

  test("exchange draws two opposed horizontal arrows, distinct from the vertical swap", () => {
    const exchange = render(<Icon name="exchange" />).container.querySelector("path");
    const swap = render(<Icon name="swap" />).container.querySelector("path");

    expect(exchange).toHaveAttribute("d", "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4");
    expect(swap?.getAttribute("d")).not.toBe(exchange?.getAttribute("d"));
  });

  test("defaults to 24px and accepts 30px", () => {
    const small = render(<Icon name="ball" />).container.querySelector("svg");
    const large = render(<Icon name="ball" size={30} />).container.querySelector("svg");

    expect(small).toHaveAttribute("width", "24");
    expect(large).toHaveAttribute("width", "30");
    expect(large).toHaveAttribute("height", "30");
  });

  test("strokes with currentColor so the parent sets the colour", () => {
    const svg = render(<Icon name="x" />).container.querySelector("svg");
    expect(svg).toHaveAttribute("stroke", "currentColor");
  });
});
