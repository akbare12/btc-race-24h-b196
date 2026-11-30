import { runBars } from './vendor/makefun-bars.ts';
/* Vol-Scaled True-Anchor Washout Sniper V178-24h — BTC race bot (btc-race-24h-20261130-0200) */
/* L1 vol-scaled dip gate, L2 true-anchor arming (LATCH), L3 trough+rebound trigger, L4 staged entry/exit, L5 insurance micro-buy. */
const MIC = 1000000n;
const CHUNK = 179n * MIC;
const STAGES = 3;
const KVOL = 3.8;
const OFF = 79n;
const TP = 248n;
const SL = 145n;
const TROUGH_WAIT = 8;
const REBOUND = 20n;
const COOLDOWN = 120;
const WIN_LO = 60;
const WIN_HI = 1350;
const TRAIL_ARM = 130n;
const TRAIL_GIVE = 80n;
const MICRO = 1500000n;
const BUY_SLIP = 30;
const SELL_SLIP = 100;
let SYM = 'CBBTC';
const closes: bigint[] = [];
let firstOpen = 0n;
let armed = false;
let trough = 0n;
let troughBar = -1;
let entered = false;
let triggerBar = -1;
let stageFills = 0;
let pendingId: string | null = null;
let exitId: string | null = null;
let exitSent = false;
let peak = 0n;
let prevHolding = false;
let trades = 0;
let shots = 0;
let lastSellBar = -1000000;
let insSent = false;
function sma360(): bigint { const n = Math.min(closes.length, 360); if (n === 0) return 0n; let s = 0n; for (let k = closes.length - n; k < closes.length; k++) s += closes[k]!; return s / BigInt(n); }
function maxClose480(): bigint { let m = 0n; const from = Math.max(0, closes.length - 480); for (let k = from; k < closes.length; k++) if (closes[k]! > m) m = closes[k]!; return m; }
function retBps(back: number): bigint { const n = closes.length; if (n <= back) return 0n; const a = closes[n - 1]!; const b = closes[n - 1 - back]!; return ((a - b) * 10000n) / b; }
function vol60(): number { const n = closes.length; if (n < 2) return 0; const m = Math.min(120, n - 1); let ss = 0; for (let k = n - m; k < n; k++) { const r = Number(((closes[k]! - closes[k - 1]!) * 10000n) / closes[k - 1]!); ss += r * r; } return Math.sqrt(ss / m) * Math.sqrt(60); }
async function onBatch(state: any, batch: any) {
  const i = state.seq;
  if (state.warmingUp) return [];
  const bar = batch.bars.find((b: any) => b.symbol === SYM);
  if (!bar) return [];
  const c = BigInt(bar.c);
  closes.push(c);
  if (firstOpen === 0n) firstOpen = BigInt(bar.o);
  if (closes.length < 50) return [];
  for (const f of batch.fills) {
    if (f.status === 'filled') trades++;
    if (pendingId !== null && f.client_id === pendingId) { if (f.status === 'filled') stageFills++; pendingId = null; }
    if (exitId !== null && f.client_id === exitId) { if (f.status === 'filled') { exitId = null; exitSent = false; entered = false; armed = false; trough = 0n; peak = 0n; shots++; lastSellBar = i; } else { exitId = null; exitSent = false; } }
  }
  const held = state.positions.get(SYM);
  const val = held ? state.value(SYM, held.qty) : 0n;
  const holding = !!held && val >= MIC;
  if (holding && !prevHolding) peak = 0n;
  prevHolding = holding;
  if (i === 1436 && trades === 0 && !holding && !insSent && state.cash >= 2n * MIC) { insSent = true; return [{ side: 'buy', symbol: SYM, notional_quote_units: MICRO, max_slippage_bps: BUY_SLIP, client_id: 'ins1436' }]; }
  if (holding && held) {
    const cost = held.cost;
    const gain = cost > 0n ? ((val - cost) * 10000n) / cost : 0n;
    if (gain > peak) peak = gain;
    const exit = gain <= -SL || gain >= TP || (peak >= TRAIL_ARM && gain <= peak - TRAIL_GIVE);
    if (exit) { if (!exitSent) { exitSent = true; const id = 'x' + i; exitId = id; return [{ side: 'sell', symbol: SYM, qty: held.qty, max_slippage_bps: SELL_SLIP, client_id: id }]; } return []; }
  }
  const mc = maxClose480();
  const dropHi = mc > 0n ? ((mc - c) * 10000n) / mc : 0n;
  const dynDip = BigInt(Math.max(130, Math.round(KVOL * vol60())));
  const sm = sma360();
  const anchor = firstOpen < sm ? firstOpen : sm;
  const anchorOk = anchor > 0n && c <= (anchor * (10000n - OFF)) / 10000n;
  if (!armed && !entered && !holding && shots < 2 && i >= WIN_LO && i <= WIN_HI && i - lastSellBar >= COOLDOWN && dropHi >= dynDip && anchorOk) { armed = true; trough = c; troughBar = i; }
  if (armed && !entered && c < trough) { trough = c; troughBar = i; }
  if (armed && !entered && !holding && i - troughBar >= TROUGH_WAIT && ((c - trough) * 10000n) / trough >= REBOUND && retBps(5) > 0n && retBps(30) >= -40n) {
    entered = true; triggerBar = i; stageFills = 0;
    const id = 'c' + i + 's1'; pendingId = id;
    return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: BUY_SLIP, client_id: id }];
  }
  if (entered && stageFills === 0 && pendingId === null && i - triggerBar > 10) { entered = false; armed = false; trough = 0n; triggerBar = -1; }
  if (entered && pendingId === null && stageFills < STAGES && i > triggerBar && (stageFills > 0 || i - triggerBar <= 10) && state.cash >= CHUNK) {
    const st = stageFills + 1;
    const id = 'c' + i + 's' + st; pendingId = id;
    return [{ side: 'buy', symbol: SYM, notional_quote_units: CHUNK, max_slippage_bps: BUY_SLIP, client_id: id }];
  }
  return [];
}
await runBars({ onHello(s: any) { const h = s.hello; if (h && h.symbols && h.symbols.length > 0) SYM = h.symbols[0].symbol; }, onBatch });
