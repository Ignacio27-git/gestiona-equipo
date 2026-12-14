import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { canShareFile, downloadFile, shareFile } from "@/app/equipos/[teamId]/partidos/[matchId]/_lib/share-file";

const FILE = new File(["%PDF-1.3"], "benjamin-a-vs-betis-2026-12-13.pdf", { type: "application/pdf" });

type NavigatorStub = { canShare?: (data: ShareData) => boolean; share?: (data: ShareData) => Promise<void> };

function stubNavigator(stub: NavigatorStub) {
  for (const key of ["canShare", "share"] as const) {
    Object.defineProperty(navigator, key, { configurable: true, writable: true, value: stub[key] });
  }
}

let clicked: { download: string; href: string }[];
let created: Blob[];
let revoked: string[];

beforeEach(() => {
  clicked = [];
  created = [];
  revoked = [];
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ download: this.download, href: this.href });
  });
  URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
    created.push(blob as Blob);
    return `blob:report-${created.length}`;
  });
  URL.revokeObjectURL = vi.fn((url: string) => {
    revoked.push(url);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  delete (navigator as NavigatorStub).canShare;
  delete (navigator as NavigatorStub).share;
});

describe("canShareFile", () => {
  test("is true only when the browser can share this file", () => {
    const canShare = vi.fn(() => true);
    stubNavigator({ canShare, share: vi.fn() });
    expect(canShareFile(FILE)).toBe(true);
    expect(canShare).toHaveBeenCalledWith({ files: [FILE] });

    stubNavigator({ canShare: () => false, share: vi.fn() });
    expect(canShareFile(FILE)).toBe(false);
  });

  test("is false when the Web Share API is missing or incomplete", () => {
    stubNavigator({});
    expect(canShareFile(FILE)).toBe(false);
    stubNavigator({ canShare: () => true });
    expect(canShareFile(FILE)).toBe(false);
  });
});

describe("shareFile", () => {
  test("shares the file once and downloads nothing (S2.7a)", async () => {
    const share = vi.fn(async () => undefined);
    stubNavigator({ canShare: () => true, share });

    expect(await shareFile(FILE)).toBe("shared");

    expect(share).toHaveBeenCalledTimes(1);
    expect(share).toHaveBeenCalledWith({ files: [FILE] });
    expect(clicked).toEqual([]);
  });

  test("calls share before yielding, so the tap keeps its user activation", () => {
    const share = vi.fn(() => new Promise<void>(() => {}));
    stubNavigator({ canShare: () => true, share });

    void shareFile(FILE);

    expect(share).toHaveBeenCalledTimes(1);
  });

  test("a cancelled share is silent and does not download (S2.7b)", async () => {
    stubNavigator({
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException("Share canceled", "AbortError");
      }),
    });

    expect(await shareFile(FILE)).toBe("cancelled");

    expect(clicked).toEqual([]);
  });

  test("any other share error falls back to the download", async () => {
    stubNavigator({
      canShare: () => true,
      share: vi.fn(async () => {
        throw new DOMException("Not allowed", "NotAllowedError");
      }),
    });

    expect(await shareFile(FILE)).toBe("downloaded");

    expect(clicked).toEqual([{ download: "benjamin-a-vs-betis-2026-12-13.pdf", href: "blob:report-1" }]);
  });

  test("without share support it downloads", async () => {
    stubNavigator({});

    expect(await shareFile(FILE)).toBe("downloaded");

    expect(clicked).toHaveLength(1);
  });
});

describe("downloadFile", () => {
  test("clicks an anchor that downloads the file under its name (S2.7c)", () => {
    downloadFile(FILE);

    expect(created).toEqual([FILE]);
    expect(clicked).toEqual([{ download: "benjamin-a-vs-betis-2026-12-13.pdf", href: "blob:report-1" }]);
    expect(document.querySelector("a[download]")).toBeNull();
  });

  test("revokes the object URL on a later task, not while the download starts (R2.11)", () => {
    vi.useFakeTimers();

    downloadFile(FILE);
    expect(revoked).toEqual([]);

    vi.runAllTimers();
    expect(revoked).toEqual(["blob:report-1"]);
  });
});
