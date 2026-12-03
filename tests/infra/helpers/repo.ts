import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** Repo root resolved from this file's location, never from the working directory. */
export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

export function repoPath(...segments: string[]): string {
  return join(REPO_ROOT, ...segments);
}

export function repoFileExists(relativePath: string): boolean {
  return existsSync(repoPath(relativePath));
}

export function readRepoFile(relativePath: string): string {
  return readFileSync(repoPath(relativePath), "utf8");
}

export const MIGRATIONS_DIR = "supabase/migrations";

/** File names (sorted lexicographically) inside supabase/migrations; empty if the folder is missing. */
export function listMigrations(): string[] {
  const dir = repoPath(MIGRATIONS_DIR);
  if (!existsSync(dir)) return [];
  return readdirSync(dir).sort();
}

/** Every file under a repo-relative directory, as repo-relative POSIX paths. */
export function listRepoFiles(relativeDir: string): string[] {
  const root = repoPath(relativeDir);
  if (!existsSync(root)) return [];
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else found.push(full.slice(REPO_ROOT.length + 1).split("\\").join("/"));
    }
  };
  walk(root);
  return found.sort();
}
