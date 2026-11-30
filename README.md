# Vol-Scaled True-Anchor Washout Sniper V178-24h — BTC race bot (btc-race-24h-20261130-0200)

A 5-layer BTC race bot for the make.fun 24h bars-replay race. Long-only, one position, staged entries on a vol-scaled washout dip against a true anchor.

## Architecture

- **L1 Vol-Scaled Dip Gate** — vol60 = RMS of the last 120 absolute 1-bar returns × sqrt(60); dynamic dip threshold = max(130 bps, 3.8 × vol60). A setup needs drop from the 480-bar max close at or beyond that threshold.
- **L2 True-Anchor Arming (LATCH)** — anchor = min(first open, SMA360); arming needs close ≤ anchor × (1 − 79 bps). Once armed the setup stays alive and the trough keeps tracking new lows until the trigger fires; the latch resets only on a sell fill or a staging abandon.
- **L3 Trough + Rebound Trigger** — buy only when the trough is at least 8 bars old, rebound ≥ +20 bps, 5-bar return > 0 and 30-bar return ≥ −40 bps. Entry window bars 60–1350, max 2 shots, 120-bar cooldown between shots.
- **L4 Staged Entry / Exit** — 3 stages of $179 per bar (one chunk per bar, counted from fills matched by explicit client_id), buy slippage 30 bps. Exits: hard stop at −145 bps, take-profit at +248 bps, trailing stop arms at peak gain +130 bps and exits on an 80 bps giveback. Sell-all always uses the full held quantity; sub-$1 positions count as flat.
- **L5 Insurance** — at bar 1436, if zero trades filled and cash ≥ $2, a $1.50 micro-buy guarantees the ≥1-trade race guardrail.

## Safety

- All money math is BigInt (`n` suffix on every literal compared with SDK values); gain-tracking variables such as peak are BigInt too.
- Staging branch has no `!holding` condition; the holding branch checks exits first and falls through to staging when there is no exit.
- Early-bar guard: no decisions before 50 bars of history; SMA is clamped to the available history length.

## Grade

- Net PnL: +$7.687672 USDC (grade-local rev1, driver process)
- Trades / win rate / max drawdown / rejected: 4 trades, win rate 100%, max drawdown 0.50%, 0 rejected; fees $0.432763 (net PnL at 2x fees +$7.252165)
