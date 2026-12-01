[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) [![rank](https://make.fun/badge/token-radar-01/Shallowhave/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) [![reward](https://make.fun/badge/token-radar-01/Shallowhave/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Radar — make.fun token-radar-01 entry

Pre-token protocols from the sealed DefiLlama snapshot (2026-11-14, 758 protocols),
ranked by implied value if they issued a token, with a usable web dashboard.

- Account: make.fun `@shallowhave` (GitHub `shallowhave`)
- Payout wallet (linked, Primary): `xZNe15bXGtFFzd57ZZQeNzZXv4f9raTSXEs8sGwq1qp` (Solana USDC)
- Snapshot: 758 protocols, watchlist floor $50,000,000, 40 watchlist protocols
- Board: 226 rows — all 40 watchlist protocols plus every other rankable
  pre-token protocol in the snapshot (186 below the floor). 226 distinct
  implied values, ranks 1..226, farm plans of 8 steps per row.

## Model (radar-2, `lib/model.ts`)

Derived only from snapshot figures; no protocol name is special-cased:

```
implied = round( tvl_usd x 0.30
  x (1 + clamp(change_7d, -80, 150) / 100 x 0.8)
  x (0.55 + min(age_days, 1460) / 1460 x 0.45)
  x (1 + 0.03 x min(chains - 1, 5))
  x (0.97 if 7d growth is unreported, else 1) )
```

Growth counts more than in the starter (weight 0.8, wider clamp) because a
protocol still gaining TVL meets demand if it issues a token; maturity runs
to four years; chain breadth is a small tie-breaker only. The dashboard
(`dashboard/app.js`, `impliedOf`) recomputes every row with the same function
and shows the check in each protocol's detail view.

## Farm plans

8 steps per protocol, derived from category, chains, TVL and age: a fresh
wallet, the category-specific main action, a second qualifying action of a
different kind, a weekly action, a second-chain (or second-feature) step,
a hold period, a points/rewards check, and a farm log. Each step states
its cost and time.

## Dashboard

Static page, no network: search, category filter, chain filter,
watchlist-only scope, pre-token / live-token tabs, sorting, top-3 spotlight,
per-protocol detail with the model breakdown and farm plan, and a worked
model example for rank 1. Source is 37,028 bytes (under the 65,536-byte
dossier text cap).

## Run it (Node 22.18+, standard library only)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/`, `out/screenshots/`
and `out/dossier.json`. Two runs produce byte-identical output (verified).

## Verification done locally

- 226 rows, watchlist 40/40, ranks 1..226, implied values strictly
  non-increasing and all distinct, farm steps 8 per row at 124–195 chars
- Every implied value independently recomputed from the snapshot in Python
  and matched `board.json` (0 mismatches); `data.js` multipliers match too
- Screenshots regenerated from the real dashboard with headless Chromium
  (board / detail / filtered), 1440x900, each under 512 KiB
- `dossier.json` rebuilt with the vendored `buildDossier` and byte-matched
- Two full runs byte-identical (`diff -r` clean)

## Before submission (not done)

1. Create a public GitHub repo under `shallowhave` (created after the
   competition opened, 2026-11-14) with an OSI-approved license, and push
   this tree (`main.ts`, `lib/`, `vendor/`, `dashboard/`, `screenshots/`,
   `LICENSE`) at one commit.
2. Submit with the linked Solana wallet signature (`make.fun entry v1`
   message). Submission is at most 5 per UTC day, 10 total; the latest
   receipted submission before 2026-12-14 18:00 is the final entry.
3. Session transcripts must be attached (the build session's harness log);
   hand-written or exported logs without provider usage are rejected.

## About this rebuild (v2)

The first entry was rejected at the transcript gate: its sessions only
accounted for 195/1335 counted lines (14.6%, need 30%) and `main.ts` had
zero authored lines, because `main.ts` came from the kit starter. This
directory is a from-scratch rebuild: `main.ts`, `lib/model.ts` and the
whole `dashboard/` were written by hand in the session that built this
entry, without reading the old entry's files or the kit starter's code.
The vendor file and LICENSE are kit-provided and copied unchanged. The
board reproduces the verified v1 board exactly: 226 rows, same top 5
(Steakhouse Financial $669,623,112; Gauntlet $408,095,006; Veda
$375,084,205; USDD $242,321,008; Upshift $141,183,602).
