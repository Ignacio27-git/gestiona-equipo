// Testable core of the RFAF spike script (step 0.6). Everything that touches the world
// (network, clock, disk, importer wiring) is injected, so RP-9 is verified offline.
import type { TeamImportSource } from "@/application/importer/team-importer";
import { SEED_PAGES } from "@/infrastructure/rfaf";

const seedUrl = (name: string) => SEED_PAGES.find((page) => page.name === name)?.url ?? "";

/** D-28: the administrator pastes the two RFAF URLs; the spike defaults to the user-provided pair. */
export const DEFAULT_SOURCE: TeamImportSource = {
  calendarUrl: seedUrl("calendar"),
  teamUrl: seedUrl("team"),
};

export interface SpikeOptions {
  live: boolean;
  saveFixtures: boolean;
  anonymizeDir: string | null;
  source: TeamImportSource;
}

export interface CapturedPage {
  path: string;
  status: number;
  contentType: string | null;
  bytes: Uint8Array;
}

export interface RfafDeps {
  fetch: (url: string, init: RequestInit) => Promise<Response>;
  sleep(ms: number): Promise<void>;
  now(): number;
  contact: string;
  onResponse?(page: CapturedPage): void;
}

export interface SpikeIo {
  fetch: RfafDeps["fetch"];
  /** Fixture-backed fetch used when --live is absent: the network is unreachable by construction. */
  fixtureFetch: RfafDeps["fetch"];
  sleep(ms: number): Promise<void>;
  now(): number;
  log(line: string): void;
  /** Loads .env.local into the env object passed to run() when the file exists. */
  loadEnvFile(): void;
  fs: {
    mkdir(path: string): Promise<void>;
    writeFile(path: string, data: string | Uint8Array): Promise<void>;
    readdir(path: string): Promise<string[]>;
    readFile(path: string): Promise<Uint8Array>;
  };
  /** Offline: rewrites a raw capture folder into committable fixtures and reports what it did. */
  anonymize(directory: string): Promise<string[]>;
  /**
   * Seeded capture (task 3.2a): fetches the fixed list of user-provided public pages through the
   * guarded client and hands each raw response to onPage under a stable name.
   */
  captureSeeds(deps: RfafDeps, onPage: (name: string, page: CapturedPage) => void): Promise<{ requestCount: number }>;
  /** Runs the import against the given transport and reports what to print. */
  execute(options: SpikeOptions, deps: RfafDeps): Promise<{ lines: string[]; requestCount: number }>;
}

export const CAPTURES_DIR = ".rfaf-captures";
const OFFLINE_CONTACT = "offline-fixtures";
const REQUEST_CAP = 15;

const URL_FLAGS: Record<string, keyof TeamImportSource> = {
  "--calendar-url": "calendarUrl",
  "--team-url": "teamUrl",
};

export function parseArgs(argv: string[]): SpikeOptions {
  const options: SpikeOptions = {
    live: false,
    saveFixtures: false,
    anonymizeDir: null,
    source: { ...DEFAULT_SOURCE },
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index] as string;
    const equals = argument.indexOf("=");
    const flag = equals === -1 ? argument : argument.slice(0, equals);
    if (flag === "--live") options.live = true;
    else if (flag === "--save-fixtures") options.saveFixtures = true;
    else if (flag === "--anonymize" || flag in URL_FLAGS) {
      let value: string | undefined;
      if (equals !== -1) value = argument.slice(equals + 1);
      else {
        index += 1;
        value = argv[index];
      }
      if (value === undefined || value === "") throw new Error(`${flag} needs a value`);
      if (flag === "--anonymize") options.anonymizeDir = value;
      else options.source[URL_FLAGS[flag] as keyof TeamImportSource] = value;
    } else throw new Error(`Unknown argument: ${argument}`);
  }
  return options;
}

function timestamp(epochMs: number): string {
  return new Date(epochMs).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
}

/** Collects raw pages for --save-fixtures; headers and cookies are never part of a capture. */
function createCapture(io: SpikeIo) {
  const directory = `${CAPTURES_DIR}/${timestamp(io.now())}`;
  const manifest: Array<{ file: string; path: string; status: number; contentType: string | null }> = [];
  const save = (file: string, page: CapturedPage) => {
    manifest.push({ file, path: page.path, status: page.status, contentType: page.contentType });
    pending.push(io.fs.writeFile(`${directory}/${file}`, page.bytes));
  };
  const pending: Promise<void>[] = [];
  pending.push(io.fs.mkdir(directory));
  return {
    onResponse(page: CapturedPage) {
      save(`${String(manifest.length + 1).padStart(2, "0")}-page.html`, page);
    },
    onSeedPage(name: string, page: CapturedPage) {
      save(`${name}.html`, page);
    },
    async finish() {
      await Promise.all(pending);
      await io.fs.writeFile(`${directory}/manifest.json`, JSON.stringify(manifest, null, 2));
      return directory;
    },
  };
}

export async function run(
  argv: string[],
  env: Record<string, string | undefined>,
  io: SpikeIo,
): Promise<number> {
  let options: SpikeOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    io.log((error as Error).message);
    return 2;
  }

  if (options.anonymizeDir !== null) {
    try {
      for (const line of await io.anonymize(options.anonymizeDir)) io.log(line);
      return 0;
    } catch (error) {
      io.log((error as Error).message);
      return 1;
    }
  }

  let contact = OFFLINE_CONTACT;
  if (options.live) {
    io.loadEnvFile();
    const configured = env.RFAF_CONTACT?.trim();
    if (!configured) {
      io.log("--live needs RFAF_CONTACT (an email or URL for the User-Agent): set it in .env.local.");
      return 1;
    }
    contact = configured;
  } else if (options.saveFixtures) {
    io.log("--save-fixtures only works together with --live; nothing will be saved.");
  }

  const capture = options.live && options.saveFixtures ? createCapture(io) : null;
  const deps: RfafDeps = {
    fetch: options.live ? io.fetch : io.fixtureFetch,
    // Offline there is no server to be polite to: the 3 s spacing only applies to real requests.
    sleep: options.live ? io.sleep : async () => {},
    now: io.now,
    contact,
    ...(capture ? { onResponse: (page: CapturedPage) => capture.onResponse(page) } : {}),
  };

  const started = io.now();
  try {
    const result = capture
      ? { lines: [] as string[], ...(await io.captureSeeds(deps, (name, page) => capture.onSeedPage(name, page))) }
      : await io.execute(options, deps);
    for (const line of result.lines) io.log(line);
    io.log(`requests ${result.requestCount}/${REQUEST_CAP}`);
    io.log(`elapsed ${Math.round((io.now() - started) / 1000)}s`);
    return 0;
  } catch (error) {
    io.log((error as Error).message);
    return 1;
  } finally {
    if (capture) io.log(`raw captures saved in ${await capture.finish()} (local only, never commit)`);
  }
}
