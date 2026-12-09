// Thin entry of the RFAF spike (step 0.6): wires the real world into the testable core.
// Offline by default; any network use needs --live. See docs/ROADMAP.md step 0.6.
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";

import {
  RFAF_ANONYMIZE_CONFIG,
  captureSeedPages,
  createAnonymizer,
  createFixtureFetch,
} from "@/infrastructure/rfaf";

import { run, type SpikeIo } from "./rfaf-spike-core";
import { FIXTURES_DIR, execute, readFixture } from "./rfaf-spike-wiring";

const ENV_FILE = ".env.local";

const io: SpikeIo = {
  fetch: (url, init) => fetch(url, init),
  fixtureFetch: createFixtureFetch(readFixture),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  now: () => Date.now(),
  log: (line) => console.log(line),
  loadEnvFile: () => {
    if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  },
  fs: {
    mkdir: async (path) => {
      await mkdir(path, { recursive: true });
    },
    writeFile: (path, data) => writeFile(path, data),
    readdir: (path) => readdir(path),
    readFile: async (path) => new Uint8Array(await readFile(path)),
  },
  anonymize: async (directory) => {
    if (RFAF_ANONYMIZE_CONFIG.personSelectors.length === 0) {
      throw new Error("No person selectors configured yet (task 3.3): refusing to write fixtures.");
    }
    const files = (await io.fs.readdir(directory)).filter((file) => file.endsWith(".html")).sort();
    const pages = await Promise.all(files.map((file) => io.fs.readFile(`${directory}/${file}`)));
    const anonymized = createAnonymizer(RFAF_ANONYMIZE_CONFIG).anonymizeBytes(pages);
    await io.fs.mkdir(FIXTURES_DIR);
    await Promise.all(files.map((file, index) => io.fs.writeFile(`${FIXTURES_DIR}/${file}`, anonymized[index] as Uint8Array)));
    return [`anonymized ${files.length} pages into ${FIXTURES_DIR}`];
  },
  captureSeeds: (deps, onPage) => captureSeedPages(deps, onPage),
  execute,
};

void run(process.argv.slice(2), process.env, io).then((code) => {
  process.exitCode = code;
});
