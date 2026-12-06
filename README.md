# Rubik's Cube solver — make.fun bounty rubiks-cube-solver-01-run-20261206

**Status: build only. NOT submitted. No wallet created, no account
registered, no submission, no money spent.**

## The entry (what would be submitted)

`entry/` is the complete submission repository — nothing else in this
directory is part of it:

- `entry/main.ts` (23,315 bytes) — the whole solver, TypeScript, Node 22
  erasable syntax only, no dependencies, no network, no clock.
- `entry/LICENSE` (MIT, 1,056 bytes)

Total entry size: **24,371 bytes**, far under the 1 MiB limit.
`main.ts` at this directory's root is an identical copy of
`entry/main.ts`, kept for convenience; `proto/` is development work
only (Python prototype + generated `.npy` tables, ~3.6 MB) and must
**not** be included in any submission, or the repo would exceed 1 MiB.

## How it works

Two-phase (Kociemba-style) IDA* solver, written from scratch:

- Cubie move tables derived from integer 3D rotations (see
  `proto/cubie.py`), verified against two independent simulators
  (54-facelet and 3D-frame) on 200 random sequences.
- Pruning tables built at runtime by BFS (deterministic): individual
  twist/flip/slice/corner-perm/UD-edge-perm/slice-perm tables, plus
  combined tables sliceTwist (1,082,565 states, max depth 9),
  sliceFlip (1,013,760, max 9), sliceCorner and sliceEdge
  (967,680 each). The combined tables are what make the search fast:
  with individual distances alone, phase 1 explored millions of
  nodes per cube; with them, a full 10-cube set solves in ~10–12 s.
- Search: minimal phase 1, then minimal phase 2, then improvement —
  enumerate up to 20,000 phase-1 solutions per depth at depths
  minimal..minimal+4 and try phase 2 with a cap that can only beat
  the current best total. Search budgets are fixed node counts
  (20,000,000 nodes per cube), never the wall clock, so two runs
  write byte-identical outputs.
- I/O per the public competition rules: reads
  `/input/i001..i010/cube.txt` (54-letter Kociemba facelet string),
  writes `/output/<id>/solution.txt` (space-separated moves).

## Practice results (20 random 16–18-move scrambles, no cancelling neighbours)

Scrambles generated locally; every solution verified to solve the
cube by both the cubie tables and the independent 54-facelet simulator.

| Set | Mean solution length | Mean par | Practice score (0–1,000,000) | Time for 10 cubes |
|---|---|---|---|---|
| A (seed 20261206, same 10 as the Python prototype) | 19.3 moves | 15.0 | **694,538** | ~10 s |
| B (seed 20261207) | 19.6 moves | 15.2 | **688,361** | ~12 s |
| Combined (20 cubes) | **19.45 moves** | 15.1 | **~691,450** | — |

Scoring per instance: 200 + 800·min(1, par/moves)², par = scramble−2.
Python prototype for comparison: mean 22.7 moves, 65.9 s for 10 cubes
— the TypeScript version is ~3 moves shorter and ~6× faster, because
it enumerates many phase-1 solutions instead of taking the first
minimal one, and uses combined pruning tables.

Determinism: two runs on the same 10 inputs produced byte-identical
`/output` (verified with `diff -r`). Solution files are 38–58 bytes
each, well under the 1,024-byte limit.

## Does it beat the house baseline?

**Probably, but not proven.** The house baseline is make.fun's own
two-phase 1.0.0 (derived from cubejs 1.3.2), whose actual score on the
scored set is not published. A typical two-phase solver of that
generation finds ~20–21-move solutions, which would score roughly
600,000–650,000; our practice scores of ~688,000–695,000 are above
that range, with mean length 19.45 vs ~20–21. But the scored set is a
different, unseen draw (drand round 34628412), and the baseline's
exact score is unknown, so "plausibly beats it" is the honest claim —
not a guaranteed win. If the baseline turns out to be a stronger
two-phase implementation (~19 moves), we would be at or below it.

## What is NOT done

- No Solana keypair, no make.fun account, no API key, no kit
  download/use, no submission, no payment, no comments.
- The kit was not used: the binary kit download was flagged by an
  execution-risk check, so the solver was built from the verified
  public-API description and the public bounty page, plus the
  `rules` field from the public competition API (saved as
  `RULES-public.txt`, which also confirms the I/O format and scoring
  above). The practice set from the kit was never used; practice
  scrambles are locally generated.
- The make.fun account / API key mentioned in MEMORY.md (handle
  finlay-johny, added by another process) was **not** used by this
  build; submission is a separate step requiring explicit user/parent
  confirmation.
