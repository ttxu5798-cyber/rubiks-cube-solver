// Rubik's Cube solver for make.fun bounty rubiks-cube-solver-01-run-20261206.
// Build only: no wallet, no registration, no submission, no network.
// Two-phase (Kociemba-style) IDA* solver. All move tables were derived
// from 3D geometry by our own prototype (proto/cubie.py); no solver
// library was copied. Pruning tables are built at runtime by BFS, so
// the repository stays small and the program is fully deterministic:
// search budgets are fixed node counts, never the wall clock.
//
// I/O (per the public competition rules, fetched from the public API):
//   reads  /input/i001..i010/cube.txt  (54-letter facelet string,
//          Kociemba order, faces U,R,F,D,L,B)
//   writes /output/<id>/solution.txt (moves separated by spaces,
//          e.g. "U R' F2 ...", at most 1024 bytes)
// Node 22 runs `node /bot/main.ts` with TypeScript types stripped
// (erasable syntax only in this file).
import * as fs from "node:fs";
import * as path from "node:path";

const MOVE_NAMES = ["U", "U2", "U'", "R", "R2", "R'", "F", "F2", "F'",
  "D", "D2", "D'", "L", "L2", "L'", "B", "B2", "B'"];
// cubie move tables: [position][move] -> destination position / delta.
// Derived from integer 3D rotations; verified against two independent
// simulators (54-facelet and 3D-frame) on 200 random sequences.
const CP = [[1, 2, 3, 3, 7, 4, 4, 5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [2, 3, 0, 1, 1, 1, 0, 4, 5, 1, 1, 1, 5, 6, 2, 1, 1, 1],
  [3, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 1, 5, 6, 6, 7, 3],
  [0, 1, 2, 7, 4, 0, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 6, 7],
  [4, 4, 4, 0, 3, 7, 5, 1, 0, 7, 6, 5, 4, 4, 4, 4, 4, 4],
  [5, 5, 5, 5, 5, 5, 1, 0, 4, 4, 7, 6, 6, 2, 1, 5, 5, 5],
  [6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 4, 7, 2, 1, 5, 7, 3, 2],
  [7, 7, 7, 4, 0, 3, 7, 7, 7, 6, 5, 4, 7, 7, 7, 3, 2, 6]];
const CO = [[0, 0, 0, 1, 0, 1, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 2, 0, 2, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1, 2, 0, 2],
  [0, 0, 0, 2, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
  [0, 0, 0, 2, 0, 2, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 0, 0, 1, 0, 1, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 1, 0, 1],
  [0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2]];
const EP = [[1, 2, 3, 11, 4, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [2, 3, 0, 1, 1, 1, 8, 5, 9, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [3, 0, 1, 2, 2, 2, 2, 2, 2, 2, 2, 2, 9, 6, 10, 2, 2, 2],
  [0, 1, 2, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 10, 7, 11],
  [4, 4, 4, 8, 0, 11, 4, 4, 4, 7, 6, 5, 4, 4, 4, 4, 4, 4],
  [5, 5, 5, 5, 5, 5, 9, 1, 8, 4, 7, 6, 5, 5, 5, 5, 5, 5],
  [6, 6, 6, 6, 6, 6, 6, 6, 6, 5, 4, 7, 10, 2, 9, 6, 6, 6],
  [7, 7, 7, 7, 7, 7, 7, 7, 7, 6, 5, 4, 7, 7, 7, 11, 3, 10],
  [8, 8, 8, 0, 11, 4, 5, 9, 1, 8, 8, 8, 8, 8, 8, 8, 8, 8],
  [9, 9, 9, 9, 9, 9, 1, 8, 5, 9, 9, 9, 6, 10, 2, 9, 9, 9],
  [10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 2, 9, 6, 7, 11, 3],
  [11, 11, 11, 4, 8, 0, 11, 11, 11, 11, 11, 11, 11, 11, 11, 3, 10, 7]];
const EO = [[0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1]];

const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];
const PHASE2_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16]; // U,U2,U',D,D2,D',R2,L2,F2,B2
const OPPOSITE: { [k: number]: number } = { 0: 3, 3: 0, 1: 4, 4: 1, 2: 5, 5: 2 };
const SOLVED_SLICE = 494; // combinadic rank of slice positions {8,9,10,11}

function permToIndex(p: number[]): number {
  let idx = 0;
  const used = new Array(p.length).fill(false);
  for (let i = 0; i < p.length; i++) {
    let c = 0;
    for (let u = 0; u < p[i]; u++) if (!used[u]) c++;
    idx += c * FACT[p.length - 1 - i];
    used[p[i]] = true;
  }
  return idx;
}
function indexToPerm(idx: number, n: number): number[] {
  const p: number[] = [];
  const used = new Array(n).fill(false);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    let c = Math.floor(idx / f);
    idx %= f;
    let v = -1;
    for (let u = 0; u < n; u++) {
      if (!used[u]) { if (c === 0) { v = u; break; } c--; }
    }
    p.push(v); used[v] = true;
  }
  return p;
}
function comb(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = Math.floor(r * (n - k + i) / i);
  return r;
}
function sliceToIndex(pos: number[]): number {
  const s = [...pos].sort((a, b) => a - b);
  let idx = 0;
  for (let i = 0; i < 4; i++) idx += comb(s[i], i + 1);
  return idx;
}
function indexToSlice(idx: number): number[] {
  const pos: number[] = [];
  for (let i = 3; i >= 0; i--) {
    let p = i;
    while (comb(p + 1, i + 1) <= idx) p++;
    pos.push(p); idx -= comb(p, i + 1);
  }
  return pos.sort((a, b) => a - b);
}
function twistIndex(co7: number[]): number {
  let idx = 0;
  for (let i = 6; i >= 0; i--) idx = idx * 3 + co7[i];
  return idx;
}
function twistToCo(idx: number): number[] {
  const co: number[] = [];
  for (let i = 0; i < 7; i++) co.push(Math.floor(idx / Math.pow(3, i)) % 3);
  co.push((-co.reduce((a, b) => a + b, 0)) % 3 < 0 ? ((-co.reduce((a, b) => a + b, 0)) % 3 + 3) : (-co.reduce((a, b) => a + b, 0)) % 3);
  return co;
}
function flipIndex(eo11: number[]): number {
  let idx = 0;
  for (let i = 10; i >= 0; i--) idx = idx * 2 + eo11[i];
  return idx;
}
function flipToEo(idx: number): number[] {
  const eo: number[] = [];
  for (let i = 0; i < 11; i++) eo.push((idx >> i) & 1);
  eo.push(eo.reduce((a, b) => a + b, 0) % 2);
  return eo;
}

// Coordinate transitions (single move), via the cubie tables.
function twistMove(idx: number, m: number): number {
  const co = twistToCo(idx);
  const nco = new Array(8).fill(0);
  for (let i = 0; i < 8; i++) nco[CP[i][m]] = (co[i] + CO[i][m]) % 3;
  return twistIndex(nco.slice(0, 7));
}
function flipMove(idx: number, m: number): number {
  const eo = flipToEo(idx);
  const neo = new Array(12).fill(0);
  for (let i = 0; i < 12; i++) neo[EP[i][m]] = eo[i] ^ EO[i][m];
  return flipIndex(neo.slice(0, 11));
}
function sliceMove(idx: number, m: number): number {
  return sliceToIndex(indexToSlice(idx).map((p) => EP[p][m]));
}
function cpMoveCoord(idx: number, m: number): number {
  const cp = indexToPerm(idx, 8);
  const ncp = new Array(8).fill(0);
  for (let i = 0; i < 8; i++) ncp[CP[i][m]] = cp[i];
  return permToIndex(ncp);
}
function udepMove(idx: number, m: number): number {
  const ep = indexToPerm(idx, 8).concat([8, 9, 10, 11]);
  const nep = new Array(12).fill(0);
  for (let i = 0; i < 12; i++) nep[EP[i][m]] = ep[i];
  return permToIndex(nep.slice(0, 8));
}
function slicePermMove(idx: number, m: number): number {
  const ep = [0, 1, 2, 3, 4, 5, 6, 7].concat(indexToPerm(idx, 4).map((v) => v + 8));
  const nep = new Array(12).fill(0);
  for (let i = 0; i < 12; i++) nep[EP[i][m]] = ep[i];
  return permToIndex(nep.slice(8).map((v) => v - 8));
}

function buildMoveTable(n: number, moves: number[], trans: (s: number, m: number) => number): Uint16Array {
  const tab = new Uint16Array(n * moves.length);
  for (let s = 0; s < n; s++) {
    for (let j = 0; j < moves.length; j++) tab[s * moves.length + j] = trans(s, moves[j]);
  }
  return tab;
}
function bfsDist(n: number, moves: number[], moveTab: Uint16Array, root: number): Int8Array {
  const dist = new Int8Array(n).fill(-1);
  dist[root] = 0;
  const q = new Int32Array(n);
  let head = 0, tail = 0;
  q[tail++] = root;
  while (head < tail) {
    const s = q[head++];
    const d = dist[s] + 1;
    for (let j = 0; j < moves.length; j++) {
      const t = moveTab[s * moves.length + j];
      if (dist[t] < 0) { dist[t] = d; q[tail++] = t; }
    }
  }
  return dist;
}

interface Tables {
  mTwist: Uint16Array; dTwist: Int8Array;
  mFlip: Uint16Array; dFlip: Int8Array;
  mSlice: Uint16Array; dSlice: Int8Array;
  mCp: Uint16Array; dCp: Int8Array;
  mUdep: Uint16Array; dUdep: Int8Array;
  mSp: Uint16Array; dSp: Int8Array;
  // Combined pruning tables (BFS, all states reachable; verified in
  // Python with the same move tables: sliceTwist 1082565/1082565 max 9,
  // sliceFlip 1013760/1013760 max 9). These give a far stronger
  // heuristic than the individual distances, which is what makes the
  // search fast enough: with individual distances alone, phase 1
  // explores millions of nodes per cube.
  dSliceTwist: Int8Array; dSliceFlip: Int8Array;
  dSliceCp: Int8Array; dSliceUdep: Int8Array;
}
function bfsCombined(nA: number, nB: number, mA: Uint16Array, mB: Uint16Array, nMoves: number, rootA: number, rootB: number): Int8Array {
  const N = nA * nB;
  const dist = new Int8Array(N).fill(-1);
  const root = rootA * nB + rootB;
  dist[root] = 0;
  const q = new Int32Array(N);
  let head = 0, tail = 0;
  q[tail++] = root;
  while (head < tail) {
    const s = q[head++];
    const a = Math.floor(s / nB), b = s % nB;
    const d = dist[s] + 1;
    for (let j = 0; j < nMoves; j++) {
      const t = mA[a * nMoves + j] * nB + mB[b * nMoves + j];
      if (dist[t] < 0) { dist[t] = d; q[tail++] = t; }
    }
  }
  return dist;
}
let TABLES: Tables | null = null;
function buildTables(): Tables {
  if (TABLES) return TABLES;
  const all18 = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17];
  const mTwist = buildMoveTable(2187, all18, twistMove);
  const mFlip = buildMoveTable(2048, all18, flipMove);
  const mSlice = buildMoveTable(495, all18, sliceMove);
  const mCp = buildMoveTable(40320, PHASE2_MOVES, cpMoveCoord);
  const mUdep = buildMoveTable(40320, PHASE2_MOVES, udepMove);
  const mSp = buildMoveTable(24, PHASE2_MOVES, slicePermMove);
  TABLES = {
    mTwist, dTwist: bfsDist(2187, all18, mTwist, 0),
    mFlip, dFlip: bfsDist(2048, all18, mFlip, 0),
    mSlice, dSlice: bfsDist(495, all18, mSlice, SOLVED_SLICE),
    mCp, dCp: bfsDist(40320, PHASE2_MOVES, mCp, 0),
    mUdep, dUdep: bfsDist(40320, PHASE2_MOVES, mUdep, 0),
    mSp, dSp: bfsDist(24, PHASE2_MOVES, mSp, 0),
    dSliceTwist: bfsCombined(495, 2187, mSlice, mTwist, 18, SOLVED_SLICE, 0),
    dSliceFlip: bfsCombined(495, 2048, mSlice, mFlip, 18, SOLVED_SLICE, 0),
    dSliceCp: bfsCombined(24, 40320, mSp, mCp, 10, 0, 0),
    dSliceUdep: bfsCombined(24, 40320, mSp, mUdep, 10, 0, 0),
  };
  return TABLES;
}

// ---- cubie state ----
type State = { cp: number[]; co: number[]; ep: number[]; eo: number[] };
function solvedState(): State {
  return { cp: [0, 1, 2, 3, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0], ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
}
function applyMove(st: State, m: number): State {
  const ncp = new Array(8).fill(0), nco = new Array(8).fill(0);
  const nep = new Array(12).fill(0), neo = new Array(12).fill(0);
  for (let i = 0; i < 8; i++) { const d = CP[i][m]; ncp[d] = st.cp[i]; nco[d] = (st.co[i] + CO[i][m]) % 3; }
  for (let i = 0; i < 12; i++) { const d = EP[i][m]; nep[d] = st.ep[i]; neo[d] = st.eo[i] ^ EO[i][m]; }
  return { cp: ncp, co: nco, ep: nep, eo: neo };
}
function applyMoves(st: State, moves: number[]): State {
  let s = st;
  for (const m of moves) s = applyMove(s, m);
  return s;
}
function isSolved(st: State): boolean {
  return st.cp.every((v, i) => v === i) && st.co.every((v) => v === 0) &&
    st.ep.every((v, i) => v === i) && st.eo.every((v) => v === 0);
}
function simplifyMoves(moves: number[]): number[] {
  const stack: [number, number][] = [];
  for (const m of moves) {
    const face = Math.floor(m / 3), power = (m % 3) + 1;
    if (stack.length && stack[stack.length - 1][0] === face) {
      stack[stack.length - 1][1] = (stack[stack.length - 1][1] + power) % 4;
      if (stack[stack.length - 1][1] === 0) stack.pop();
    } else stack.push([face, power]);
  }
  return stack.map(([f, p]) => f * 3 + (p - 1));
}

// ---- facelet string <-> cubie state (Kociemba order) ----
// Facelet order: U (z -1..1, x -1..1), R (y 1..-1, z 1..-1),
// F (y 1..-1, x -1..1), D (z 1..-1, x -1..1), L (y 1..-1, z -1..1),
// B (y 1..-1, x 1..-1). Verified against the independent facelet
// simulator on 20 random scrambles.
const CORNER_POS = [[1, 1, 1], [-1, 1, 1], [-1, 1, -1], [1, 1, -1], [1, -1, 1], [-1, -1, 1], [-1, -1, -1], [1, -1, -1]];
const EDGE_POS = [[1, 1, 0], [0, 1, 1], [-1, 1, 0], [0, 1, -1], [1, -1, 0], [0, -1, 1], [-1, -1, 0], [0, -1, -1], [1, 0, 1], [-1, 0, 1], [-1, 0, -1], [1, 0, -1]];
const CORNER_ORDER = [["U", "R", "F"], ["U", "F", "L"], ["U", "L", "B"], ["U", "B", "R"], ["D", "F", "R"], ["D", "L", "F"], ["D", "B", "L"], ["D", "R", "B"]];
const CORNER_COLOURS = [["U", "R", "F"], ["U", "F", "L"], ["U", "L", "B"], ["U", "B", "R"], ["D", "F", "R"], ["D", "L", "F"], ["D", "B", "L"], ["D", "R", "B"]];
const EDGE_COLOURS = [["U", "R"], ["U", "F"], ["U", "L"], ["U", "B"], ["D", "R"], ["D", "F"], ["D", "L"], ["D", "B"], ["F", "R"], ["F", "L"], ["B", "L"], ["B", "R"]];
function faceletOrder(): { pos: number[]; face: string }[] {
  const out: { pos: number[]; face: string }[] = [];
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) out.push({ pos: [x, 1, z], face: "U" });
  for (let y = 1; y >= -1; y--) for (let z = 1; z >= -1; z--) out.push({ pos: [1, y, z], face: "R" });
  for (let y = 1; y >= -1; y--) for (let x = -1; x <= 1; x++) out.push({ pos: [x, y, 1], face: "F" });
  for (let z = 1; z >= -1; z--) for (let x = -1; x <= 1; x++) out.push({ pos: [x, -1, z], face: "D" });
  for (let y = 1; y >= -1; y--) for (let z = -1; z <= 1; z++) out.push({ pos: [-1, y, z], face: "L" });
  for (let y = 1; y >= -1; y--) for (let x = 1; x >= -1; x--) out.push({ pos: [x, y, -1], face: "B" });
  return out;
}
const FACELET_ORDER = faceletOrder();
function faceletIndex(pos: number[], face: string): number {
  for (let i = 0; i < 54; i++) {
    const o = FACELET_ORDER[i];
    if (o.face === face && o.pos[0] === pos[0] && o.pos[1] === pos[1] && o.pos[2] === pos[2]) return i;
  }
  return -1;
}
function faceletToState(s: string): State {
  const cp = new Array(8).fill(0), co = new Array(8).fill(0);
  const ep = new Array(12).fill(0), eo = new Array(12).fill(0);
  const key = (arr: string[]) => [...arr].sort().join("");
  const cornerBySet = new Map(CORNER_COLOURS.map((c, i) => [key(c), i]));
  const edgeBySet = new Map(EDGE_COLOURS.map((c, i) => [key(c), i]));
  for (let p = 0; p < 8; p++) {
    const faces = CORNER_ORDER[p];
    const cols = faces.map((f) => s[faceletIndex(CORNER_POS[p], f)]);
    const cubie = cornerBySet.get(key(cols))!;
    cp[p] = cubie;
    const primary = CORNER_COLOURS[cubie][0]; // 'U' or 'D'
    const faceOfPrimary = faces[cols.indexOf(primary)];
    co[p] = CORNER_ORDER[p].indexOf(faceOfPrimary);
  }
  for (let p = 0; p < 12; p++) {
    const pos = EDGE_POS[p];
    const normals = [[pos[0], 0, 0], [0, pos[1], 0], [0, 0, pos[2]]].filter((n) => n[0] !== 0 || n[1] !== 0 || n[2] !== 0);
    const faces = normals.map((n) => (n[0] === 1 ? "R" : n[0] === -1 ? "L" : n[1] === 1 ? "U" : n[1] === -1 ? "D" : n[2] === 1 ? "F" : "B"));
    const cols = faces.map((f) => s[faceletIndex(pos, f)]);
    const cubie = edgeBySet.get(key(cols))!;
    ep[p] = cubie;
    const primary = cubie < 8 ? EDGE_COLOURS[cubie][0] : EDGE_COLOURS[cubie][0]; // U/D for 0-7, F/B for 8-11 (first colour in list)
    const faceOfPrimary = faces[cols.indexOf(primary)];
    const posPrimary = p < 8 ? ["U", "D"] : ["F", "B"];
    eo[p] = posPrimary.includes(faceOfPrimary) ? 0 : 1;
  }
  return { cp, co, ep, eo };
}
function stateToFacelets(st: State): string {
  // Inverse of faceletToState, via cubie colours and orientations.
  const out = new Array(54).fill("?");
  for (let p = 0; p < 8; p++) {
    const cubie = st.cp[p], twist = st.co[p];
    const order = CORNER_ORDER[p];
    const colours = CORNER_COLOURS[cubie];
    for (let k = 0; k < 3; k++) {
      out[faceletIndex(CORNER_POS[p], order[(k + twist) % 3])] = colours[k];
    }
  }
  for (let p = 0; p < 12; p++) {
    const cubie = st.ep[p], flip = st.eo[p];
    const pos = EDGE_POS[p];
    const normals = [[pos[0], 0, 0], [0, pos[1], 0], [0, 0, pos[2]]].filter((n) => n[0] !== 0 || n[1] !== 0 || n[2] !== 0);
    const faces = normals.map((n) => (n[0] === 1 ? "R" : n[0] === -1 ? "L" : n[1] === 1 ? "U" : n[1] === -1 ? "D" : n[2] === 1 ? "F" : "B"));
    const posPrimary = p < 8 ? ["U", "D"] : ["F", "B"];
    const primFace = faces.find((f) => posPrimary.includes(f))!;
    const otherFace = faces.find((f) => f !== primFace)!;
    const primary = EDGE_COLOURS[cubie][0];
    const other = EDGE_COLOURS[cubie][1];
    if (flip === 0) { out[faceletIndex(pos, primFace)] = primary; out[faceletIndex(pos, otherFace)] = other; }
    else { out[faceletIndex(pos, otherFace)] = primary; out[faceletIndex(pos, primFace)] = other; }
  }
  // centres
  const centreFaces = ["U", "R", "F", "D", "L", "B"];
  const centrePos = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
  for (let i = 0; i < 6; i++) out[faceletIndex(centrePos[i], centreFaces[i])] = centreFaces[i];
  return out.join("");
}

// ---- search ----
// Fixed work budgets (node counts), never the clock, so two runs agree.
const NODE_BUDGET_PER_CUBE = 20000000;
const MAX_P1_SOLUTIONS_PER_DEPTH = 20000;
interface SearchCtx { nodes: number; budget: number; }
function coords1(st: State): [number, number, number] {
  return [twistIndex(st.co.slice(0, 7)), flipIndex(st.eo.slice(0, 11)),
    sliceToIndex(st.ep.map((v, i) => i).filter((i) => st.ep[i] >= 8))];
}
function coords2(st: State): [number, number, number] {
  return [permToIndex(st.cp), permToIndex(st.ep.slice(0, 8)), permToIndex(st.ep.slice(8).map((v) => v - 8))];
}

// Phase 2 IDA*: first solution with length <= maxDepth, or null.
function searchPhase2(cpi: number, udi: number, spi: number, maxDepth: number, ctx: SearchCtx): number[] | null {
  const T = buildTables();
  const lo = Math.max(T.dSliceCp[spi * 40320 + cpi], T.dSliceUdep[spi * 40320 + udi]);
  if (lo > maxDepth) return null;
  const path: number[] = [];
  function dfs(c: number, u: number, s: number, rem: number, lastFace: number): boolean {
    ctx.nodes++;
    if (ctx.nodes > ctx.budget) return false;
    let h = T.dSliceCp[s * 40320 + c];
    if (T.dSliceUdep[s * 40320 + u] > h) h = T.dSliceUdep[s * 40320 + u];
    if (h > rem) return false;
    if (rem === 0) return h === 0;
    for (let j = 0; j < 10; j++) {
      const m = PHASE2_MOVES[j];
      const face = Math.floor(m / 3);
      if (face === lastFace) continue;
      if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
      path.push(j);
      if (dfs(T.mCp[c * 10 + j], T.mUdep[u * 10 + j], T.mSp[s * 10 + j], rem - 1, face)) return true;
      path.pop();
      if (ctx.nodes > ctx.budget) return false;
    }
    return false;
  }
  for (let bound = lo; bound <= maxDepth; bound++) {
    path.length = 0;
    if (dfs(cpi, udi, spi, bound, -1)) return path.map((j) => PHASE2_MOVES[j]);
    if (ctx.nodes > ctx.budget) return null;
  }
  return null;
}

// Enumerate phase-1 solutions of exactly `depth`, calling cb for each.
// Stops when cb returns false or the node budget is hit.
function enumPhase1(tw: number, fl: number, sl: number, depth: number, ctx: SearchCtx, cb: (p1: number[]) => boolean): void {
  const T = buildTables();
  const path: number[] = [];
  let stop = false;
  function dfs(t: number, f: number, s: number, rem: number, lastFace: number): void {
    if (stop) return;
    ctx.nodes++;
    if (ctx.nodes > ctx.budget) { stop = true; return; }
    let h = T.dSliceTwist[s * 2187 + t];
    if (T.dSliceFlip[s * 2048 + f] > h) h = T.dSliceFlip[s * 2048 + f];
    if (h > rem) return;
    if (rem === 0) {
      if (h !== 0) return;
      if (!cb([...path])) stop = true;
      return;
    }
    for (let m = 0; m < 18; m++) {
      const face = Math.floor(m / 3);
      if (face === lastFace) continue;
      if (lastFace >= 0 && OPPOSITE[face] === lastFace && face < lastFace) continue;
      path.push(m);
      dfs(T.mTwist[t * 18 + m], T.mFlip[f * 18 + m], T.mSlice[s * 18 + m], rem - 1, face);
      path.pop();
      if (stop) return;
    }
  }
  dfs(tw, fl, sl, depth, -1);
}

function solveState(st: State): { solution: number[]; nodes: number } {
  const T = buildTables();
  const ctx: SearchCtx = { nodes: 0, budget: NODE_BUDGET_PER_CUBE };
  const [tw, fl, sl] = coords1(st);
  const lo1 = Math.max(T.dSliceTwist[sl * 2187 + tw], T.dSliceFlip[sl * 2048 + fl]);
  // Baseline solution: minimal phase 1, then minimal phase 2. lo1 is
  // only a lower bound, so try increasing depths until one is found.
  let p1min: number[] | null = null;
  let p1minLen = -1;
  for (let d = lo1; d <= 12 && p1min === null; d++) {
    enumPhase1(tw, fl, sl, d, ctx, (p1) => { p1min = p1; return false; });
    if (p1min !== null) p1minLen = d;
  }
  if (p1min === null) throw new Error("phase 1 not found");
  let best: number[] | null = null;
  let bestLen = 99;
  const st1 = applyMoves(st, p1min);
  const [cpi, udi, spi] = coords2(st1);
  const p2 = searchPhase2(cpi, udi, spi, 18, ctx);
  if (p2 === null) throw new Error("phase 2 not found");
  best = simplifyMoves([...p1min, ...p2]);
  bestLen = best.length;
  // Improve: enumerate more phase-1 solutions at depths p1minLen..p1minLen+2 and
  // try phase 2 with a cap that can only beat the current best.
  for (let extra = 0; extra <= 4; extra++) {
    const depth = p1minLen + extra;
    if (depth >= bestLen) break;
    let tried = 0;
    enumPhase1(tw, fl, sl, depth, ctx, (p1) => {
      if (extra === 0 && p1.join(",") === p1min!.join(",")) return true; // already tried
      tried++;
      if (tried > MAX_P1_SOLUTIONS_PER_DEPTH) return false;
      const s1 = applyMoves(st, p1);
      const [c2, u2, sp2] = coords2(s1);
      const cap = bestLen - depth - 1;
      const lo2 = Math.max(T.dSliceCp[sp2 * 40320 + c2], T.dSliceUdep[sp2 * 40320 + u2]);
      if (lo2 > cap) return true;
      const p2b = searchPhase2(c2, u2, sp2, cap, ctx);
      if (p2b !== null) {
        const sol = simplifyMoves([...p1, ...p2b]);
        if (sol.length < bestLen) { best = sol; bestLen = sol.length; }
      }
      return ctx.nodes <= ctx.budget;
    });
    if (ctx.nodes > ctx.budget) break;
  }
  if (!best || !isSolved(applyMoves(st, best))) throw new Error("solution does not solve");
  return { solution: best, nodes: ctx.nodes };
}

function main(): void {
  // Like the kit starter: honour MAKEFUN_INPUT_DIR / MAKEFUN_OUTPUT_DIR
  // when the local grader sets them, falling back to /input and /output
  // as mounted in the server container.
  const inputDir = process.env.MAKEFUN_INPUT_DIR ?? "/input";
  const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
  buildTables();
  for (let i = 1; i <= 10; i++) {
    const id = "i" + String(i).padStart(3, "0");
    const cubeTxt = fs.readFileSync(path.join(inputDir, id, "cube.txt"), "utf8").trim();
    const st = faceletToState(cubeTxt);
    const { solution } = solveState(st);
    const out = solution.map((m) => MOVE_NAMES[m]).join(" ");
    const dir = path.join(outputDir, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "solution.txt"), out + "\n", "utf8");
  }
}
main();
