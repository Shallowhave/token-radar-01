// Token launch radar entry point.
//
// Reads the sealed snapshot, scores every rankable pre-token protocol
// with the radar-2 model, and writes the board, the dashboard's data,
// the dashboard and screenshots, and the dossier into the output
// directory. Node standard library only; the output is byte-identical
// on every run: no timestamps, no randomness, no network.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json>

import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  readdirSync,
  copyFileSync,
} from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import {
  buildBoard,
  buildDashboardData,
  renderDataScript,
} from "./lib/model.ts";
import type { Snapshot } from "./lib/model.ts";

const REPO_DIR = dirname(fileURLToPath(import.meta.url));

function readArgs(argv: string[]): { input: string } {
  let input = "/input/snapshot.json";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--input" && i + 1 < argv.length) {
      input = argv[i + 1];
      i++;
    }
  }
  return { input };
}

function copyDir(source: string, target: string): void {
  mkdirSync(target, { recursive: true });
  const names = readdirSync(source).sort();
  for (const name of names) {
    copyFileSync(join(source, name), join(target, name));
  }
}

function main(): void {
  const { input } = readArgs(process.argv.slice(2));
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "out";

  const snapshot = JSON.parse(
    readFileSync(input, "utf8"),
  ) as Snapshot;

  const board = buildBoard(snapshot);
  const dashboardData = buildDashboardData(snapshot, board);

  mkdirSync(join(outDir, "dashboard"), { recursive: true });
  mkdirSync(join(outDir, "screenshots"), { recursive: true });

  // The ranked board: the entry's scored deliverable.
  writeFileSync(
    join(outDir, "board.json"),
    JSON.stringify(
      {
        as_of: snapshot.as_of,
        floor_usd: snapshot.floor_usd,
        rows: board,
      },
      null,
      2,
    ) + "\n",
    "utf8",
  );

  // The dashboard's data, beside the dashboard directory: the page
  // loads it with a relative script tag, so it needs no network.
  writeFileSync(
    join(outDir, "data.js"),
    renderDataScript(dashboardData),
    "utf8",
  );

  // The dashboard page and its source, and the screenshots.
  copyDir(join(REPO_DIR, "dashboard"), join(outDir, "dashboard"));
  copyDir(join(REPO_DIR, "screenshots"), join(outDir, "screenshots"));

  // The dossier the judge reads, built by the kit's own library.
  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  writeFileSync(join(outDir, "dossier.json"), dossier);

  const watchlisted = board.filter((row) =>
    snapshot.watchlist.includes(row.slug),
  ).length;
  console.log(
    `token radar: ${snapshot.protocols.length} protocols, ` +
      `${watchlisted} on the watchlist, ${board.length} rows scored`,
  );
}

main();
