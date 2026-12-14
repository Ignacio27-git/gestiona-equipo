export type ShareOutcome = "shared" | "cancelled" | "downloaded";

/** Whether the browser can hand this file to the system share sheet (Web Share level 2). */
export function canShareFile(file: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function" || typeof navigator.canShare !== "function") return false;
  return navigator.canShare({ files: [file] });
}

/** Saves the file through an object URL and a temporary `<a download>`. */
export function downloadFile(file: File): void {
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  anchor.hidden = true;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  // Some browsers start the download after the click returns: the URL is released on a later task.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/**
 * Shares the file. `navigator.share` is called before the first await, so the tap's user activation is still valid;
 * for that the file must already exist. The user closing the sheet (AbortError) is not an error and downloads nothing;
 * any other failure, or a browser that cannot share files, falls back to the download.
 */
export async function shareFile(file: File): Promise<ShareOutcome> {
  if (!canShareFile(file)) {
    downloadFile(file);
    return "downloaded";
  }
  try {
    await navigator.share({ files: [file] });
    return "shared";
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    downloadFile(file);
    return "downloaded";
  }
}
