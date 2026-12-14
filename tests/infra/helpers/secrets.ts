const SECRET_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: "sb_secret_ key", pattern: /sb_secret_/ },
  { name: "sb_publishable_ key", pattern: /sb_publishable_[A-Za-z0-9_-]{10,}/ },
  { name: "JWT", pattern: /eyJ[A-Za-z0-9_-]{10,}/ },
  { name: "age private key", pattern: /AGE-SECRET-KEY-/ },
  { name: "non-empty SUPABASE_*_KEY assignment", pattern: /^[ \t]*SUPABASE_[A-Z0-9_]*KEY[ \t]*=[ \t]*\S/m },
];

/** Names of the secret patterns found in `text`; never returns the matched values. */
export function findSecretLeaks(text: string): string[] {
  return SECRET_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ name }) => name);
}

/**
 * `<section>.secret` keys under [auth.external.*] whose value is a non-empty literal
 * (anything other than `""` or an `env(NAME)` reference).
 */
export function findExternalProviderLiteralSecrets(toml: string): string[] {
  const offenders: string[] = [];
  let section = "";
  for (const rawLine of toml.split(/\r?\n/)) {
    const line = rawLine.trim();
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1] as string;
      continue;
    }
    if (!section.startsWith("auth.external.")) continue;
    const assignment = /^secret\s*=\s*"([^"]*)"/.exec(line);
    if (!assignment) continue;
    const value = assignment[1] as string;
    if (value !== "" && !/^env\([A-Z0-9_]+\)$/.test(value)) offenders.push(`${section}.secret`);
  }
  return offenders;
}
