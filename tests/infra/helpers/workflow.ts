import { readRepoFile } from "./repo";

export const WORKFLOW_PATH = ".github/workflows/ci.yml";

/** CRLF -> LF, comment-only lines and trailing ` # comment` removed. Enough for hand-written workflows. */
export function normalizeWorkflow(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !/^\s*#/.test(line))
    .map((line) => line.replace(/\s+#.*$/, ""))
    .join("\n");
}

export function readWorkflow(): string {
  return normalizeWorkflow(readRepoFile(WORKFLOW_PATH));
}

function stripQuotes(value: string): string {
  return value.trim().replace(/^(["'])(.*)\1$/, "$2");
}

/** Values of every `run:` key, in file order. */
export function runCommands(text: string): string[] {
  return [...text.matchAll(/^\s*(?:-\s+)?run:\s*(.+)$/gm)].map((m) => stripQuotes(m[1] as string));
}

/** Values of every `uses:` key, in file order. */
export function usesRefs(text: string): string[] {
  return [...text.matchAll(/^\s*(?:-\s+)?uses:\s*(.+)$/gm)].map((m) => stripQuotes(m[1] as string));
}

/** Lines of a top-level key (e.g. `permissions`), without the key line itself. */
export function topLevelBlock(text: string, key: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start === -1) return "";
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== "" && !/^\s/.test(line)) break;
    body.push(line);
  }
  return body.join("\n");
}

/** Text of the step whose `uses:` starts with `action@`, up to the next step. */
export function stepUsing(text: string, action: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => new RegExp(`^\\s*-\\s+uses:\\s*${action}@`).test(line));
  if (start === -1) return "";
  const indent = (lines[start] as string).search(/\S/);
  const body = [lines[start] as string];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= indent) break;
    body.push(line);
  }
  return body.join("\n");
}

/** Names of the jobs under `jobs:`, in file order. */
export function jobNames(text: string): string[] {
  return topLevelBlock(text, "jobs")
    .split("\n")
    .map((line) => /^ {2}([\w-]+):\s*$/.exec(line)?.[1])
    .filter((name): name is string => name !== undefined);
}

/** Text of one job (header line excluded), up to the next job. Empty when the job does not exist. */
export function jobBlock(text: string, name: string): string {
  const lines = topLevelBlock(text, "jobs").split("\n");
  const start = lines.findIndex((line) => line === `  ${name}:`);
  if (start === -1) return "";
  const body: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() !== "" && line.search(/\S/) <= 2) break;
    body.push(line);
  }
  return body.join("\n");
}
