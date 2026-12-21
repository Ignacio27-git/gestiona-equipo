// Thin entry of `pnpm sw:build`: writes the bundled service worker to public/sw.js (LF, see .gitattributes).
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { SW_OUTPUT, buildServiceWorker } from "./build-sw";

async function main(): Promise<void> {
  const target = fileURLToPath(new URL(`../${SW_OUTPUT}`, import.meta.url));
  const source = await buildServiceWorker();
  await writeFile(target, source, "utf8");
  console.log(`Wrote ${SW_OUTPUT} (${source.length} bytes)`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
