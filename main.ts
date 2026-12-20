// Red Mesa Canyon Run — entrypoint (Node 22+).
//   node main.ts            hand in: copy game/ + screenshots/ to the output
//                           dir (MAKEFUN_OUTPUT_DIR, default /output) and write
//                           dossier.json there via the vendored make.fun library
//   node main.ts --serve    hand in as above, then also serve locally at
//                           http://localhost:8123/game/ (never on a grader run)
// The game itself is dependency-free static files under game/ (no network needed).
import { cpSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError, type DossierCaps } from "./vendor/makefun-game.ts";

const root: string = fileURLToPath(new URL(".", import.meta.url));
const out: string = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const required: string[] = [
  "game/index.html",
  "game/src/world.js",
  "game/src/game.js",
  "vendor/makefun-game.ts",
  "shots.json",
  "README.md",
  "LICENSE",
  ".makefun/owner.json",
];

function verify(): boolean {
  let ok = true;
  for (const rel of required) {
    const path = join(root, rel);
    if (!existsSync(path) || statSync(path).size === 0) {
      console.error(`MISSING  ${rel}`);
      ok = false;
    } else {
      console.log(`ok       ${rel}  (${statSync(path).size} bytes)`);
    }
  }
  if (!ok) return false;
  const html = readFileSync(join(root, "game/index.html"), "utf8");
  for (const needle of ["src/world.js", "src/game.js", "Red Mesa"]) {
    if (!html.includes(needle)) {
      console.error(`game/index.html does not reference ${needle}`);
      ok = false;
    }
  }
  const owner = JSON.parse(readFileSync(join(root, ".makefun/owner.json"), "utf8")) as {
    wallet?: string;
  };
  if (!owner.wallet) {
    console.error(".makefun/owner.json has no wallet");
    ok = false;
  }
  return ok;
}

// Flight-kit caps: the scorer's own limits, so a local run refuses exactly
// what the grader would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn(): boolean {
  mkdirSync(out, { recursive: true });
  cpSync(join(root, "game"), join(out, "game"), { recursive: true });
  mkdirSync(join(out, "screenshots"), { recursive: true });
  if (existsSync(join(root, "screenshots"))) {
    cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
  }
  try {
    const dossier = buildDossier(out, caps);
    writeFileSync(join(out, "dossier.json"), dossier);
    console.log(`hand-in  ${join(out, "dossier.json")}  (${dossier.length} bytes)`);
    return true;
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      return false;
    }
    throw err;
  }
}

function serve(port: number): void {
  const types: Record<string, string> = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".md": "text/markdown; charset=utf-8",
    ".png": "image/png",
  };
  createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url ?? "/").split("?")[0]);
    const rel = normalize(urlPath === "/" ? "game/index.html" : urlPath.replace(/^\//, ""));
    const path = join(root, rel);
    if (!path.startsWith(root) || !existsSync(path) || !statSync(path).isFile()) {
      res.writeHead(404).end("not found");
      return;
    }
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    res.end(readFileSync(path));
  }).listen(port, () => {
    console.log(`Red Mesa Canyon Run at http://localhost:${port}/game/  (Ctrl+C to stop)`);
  });
}

const args: string[] = process.argv.slice(2);
if (!verify()) {
  process.exit(1);
}
if (!handIn()) {
  process.exit(1);
}
console.log("\nRed Mesa Canyon Run — thread 10 gold gates down the canyon, then land on the mesa strip.");
console.log("Play: open game/index.html in a desktop browser, or run: node main.ts --serve");
console.log("Keys: arrows/A,D pitch+bank (mouse steers), W/S throttle, C camera, R reset.");
if (args.includes("--serve")) {
  serve(8123);
}
