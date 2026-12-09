export type CssRule = {
  /** Enclosing at-rule preludes, outermost first (e.g. `@media (...)`). */
  context: string[];
  /** Selector list, or the at-rule prelude when the body holds declarations. */
  selector: string;
  declarations: Record<string, string>;
};

const stripComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, "");

/** Splits on a separator that is not inside parentheses or quotes. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let current = "";
  for (const char of text) {
    if (quote) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === "'") quote = char;
    else if (char === "(") depth++;
    else if (char === ")") depth--;
    else if (char === separator && depth === 0) {
      parts.push(current);
      current = "";
      continue;
    }
    current += char;
  }
  parts.push(current);
  return parts;
}

function parseDeclarations(body: string): Record<string, string> {
  const declarations: Record<string, string> = {};
  for (const part of splitTopLevel(body, ";")) {
    const index = part.indexOf(":");
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) declarations[name] = value;
  }
  return declarations;
}

/** Index of the brace that closes the block opened just before `from`. */
function closingBrace(css: string, from: number): number {
  let depth = 1;
  for (let i = from; i < css.length; i++) {
    if (css[i] === "{") depth++;
    else if (css[i] === "}" && --depth === 0) return i;
  }
  throw new Error("Unbalanced braces in CSS.");
}

function walk(css: string, context: string[], out: CssRule[]): void {
  let cursor = 0;
  while (cursor < css.length) {
    const open = css.indexOf("{", cursor);
    if (open === -1) return;
    const close = closingBrace(css, open + 1);
    const prelude = css.slice(cursor, open).trim();
    const body = css.slice(open + 1, close);
    cursor = close + 1;
    if (!prelude) continue;
    if (prelude.startsWith("@") && /^@(media|layer|supports|container)\b/.test(prelude)) {
      walk(body, [...context, prelude.replace(/\s+/g, " ")], out);
    } else {
      out.push({ context, selector: prelude.replace(/\s+/g, " "), declarations: parseDeclarations(body) });
    }
  }
}

/** Flat list of rules with their at-rule context; comments are ignored. */
export function parseCss(css: string): CssRule[] {
  const rules: CssRule[] = [];
  walk(stripComments(css), [], rules);
  return rules;
}

/** Rules whose selector equals `selector` (whitespace-normalised). */
export function findRules(rules: CssRule[], selector: string): CssRule[] {
  const wanted = selector.replace(/\s+/g, " ").trim();
  return rules.filter((rule) => rule.selector === wanted);
}

/** Custom properties (`--*`) declared by a rule. */
export function tokensOf(rule: CssRule): Record<string, string> {
  return Object.fromEntries(Object.entries(rule.declarations).filter(([name]) => name.startsWith("--")));
}
