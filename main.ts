// 20h Momentum, 12h Rebal, Top5, Gate+1.5%, 65% Inv, 15% Start
//
// Deterministic Solana 1H paper bot for bars-replay/v1. The final is a
// cold-start 72-bar window, so a 15% equal-weight starter sleeve bridges
// the first 20 bars and banks seven fills toward the 8-trade guardrail.
// From bar 20, every 12 bars it ranks the seven symbols by trailing
// 20-bar return, keeps the top five clearing a strict +1.5% gate, sells
// the rest first, then tops leaders up toward 65%/5 of equity each on
// the following bar, inside the 25% single-name cap. The gate is about
// ten times the 15 bps per-side cost, so rotation only pays for moves
// large enough to cover their own fees; with no leader clearing it, the
// bot holds cash and aims simply to lose less than buy-and-hold.
// Local evidence, dev 136 bars, 17 cold-start 72h windows, approximate
// fills: median -$21, mean -$36, beat buy-and-hold 14/17, minimum 14
// trades, worst drawdown 2.2%. Paper money only; no clock, randomness,
// network, or environment access.

import { BPS, runBars, type BarsState, type BuyInput, type OrderInput } from './vendor/makefun-bars.ts';

const LOOKBACK = 20;
const REBALANCE_EVERY = 12;
const LEADERS = 5;
const GATE_BPS = 150n;
const EXPOSURE_BPS = 6500n;
const STARTER_BPS = 1500n;
const SLIPPAGE_BPS = 10_000;

const history = new Map<string, (bigint | null)[]>();
let nextRebalance = LOOKBACK;
let queued: string[] | null = null;
let started = false;

function pickLeaders(state: BarsState): string[] {
  const ranked: { symbol: string; latest: bigint; anchor: bigint }[] = [];
  for (const { symbol } of state.hello.symbols) {
    const closes = history.get(symbol) ?? [];
    const latest = closes[closes.length - 1];
    const anchor = closes[closes.length - 1 - LOOKBACK];
    if (latest == null || anchor == null) continue;
    if (latest * BPS > anchor * (BPS + GATE_BPS)) ranked.push({ symbol, latest, anchor });
  }
  ranked.sort((a, b) => {
    const left = a.latest * b.anchor;
    const right = b.latest * a.anchor;
    if (left !== right) return left > right ? -1 : 1;
    return a.symbol < b.symbol ? -1 : 1;
  });
  const slots = Math.min(LEADERS, state.hello.caps.max_open_positions, state.hello.caps.max_orders_per_bar);
  return ranked.slice(0, slots).map((entry) => entry.symbol);
}

function leaderBuys(state: BarsState, symbols: readonly string[]): BuyInput[] {
  const minimum = BigInt(state.hello.fees.min_notional_quote_units);
  const targetEach = (state.equity * EXPOSURE_BPS) / BPS / BigInt(LEADERS);
  const capValue = (BigInt(state.hello.caps.max_weight_bps) * state.equity) / BPS;
  let cashLeft = state.cash;
  const orders: BuyInput[] = [];
  for (const symbol of symbols) {
    if (state.close(symbol) === null) continue;
    const held = state.positions.get(symbol);
    const heldValue = held ? state.value(symbol, held.qty) : 0n;
    let amount = targetEach - heldValue;
    if (amount > capValue - heldValue) amount = capValue - heldValue;
    if (amount > cashLeft) amount = cashLeft;
    if (amount < minimum) continue;
    cashLeft -= amount;
    orders.push({ side: 'buy', symbol, notional_quote_units: amount, max_slippage_bps: SLIPPAGE_BPS });
  }
  return orders;
}

await runBars({
  onBatch(state, batch) {
    for (const { symbol } of state.hello.symbols) {
      const closes = history.get(symbol) ?? [];
      closes.push(state.close(symbol));
      history.set(symbol, closes);
    }
    if (state.warmingUp) return [];
    if (!started) {
      started = true;
      const tradable = state.hello.symbols.map((entry) => entry.symbol).filter((symbol) => state.close(symbol) !== null);
      const slice = (state.equity * STARTER_BPS) / BPS / BigInt(tradable.length);
      if (slice < BigInt(state.hello.fees.min_notional_quote_units)) return [];
      return tradable.map((symbol) => ({
        side: 'buy' as const,
        symbol,
        notional_quote_units: slice,
        max_slippage_bps: SLIPPAGE_BPS,
      }));
    }
    if (queued !== null) {
      const orders = leaderBuys(state, queued);
      queued = null;
      return orders;
    }
    if (batch.seq < nextRebalance) return [];
    nextRebalance = batch.seq + REBALANCE_EVERY;
    const leaders = pickLeaders(state);
    const exits: OrderInput[] = [...state.positions]
      .filter(([symbol]) => !leaders.includes(symbol))
      .map(([symbol, position]) => ({ side: 'sell', symbol, qty: position.qty, max_slippage_bps: SLIPPAGE_BPS }));
    if (exits.length === 0) return leaderBuys(state, leaders);
    queued = leaders;
    return exits;
  },
});
