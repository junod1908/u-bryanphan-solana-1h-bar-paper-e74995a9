# 20h Momentum, 12h Rebal, Top5, Gate+1.5%, 65% Inv, 15% Start

[![make.fun bounty](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9)
[![rank](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9/junod1908/u-bryanphan-solana-1h-bar-paper-e74995a9/rank.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9)
[![reward](https://make.fun/badge/u-bryanphan-solana-1h-bar-paper-e74995a9/junod1908/u-bryanphan-solana-1h-bar-paper-e74995a9/reward.svg)](https://make.fun/bounty/u-bryanphan-solana-1h-bar-paper-e74995a9)

A deterministic paper-trading bot for the make.fun `solana-bars-1h`
template (`bars-replay/v1`), built for a cold-start 72-bar final.

- Opening bar: a 15% equal-weight starter sleeve across all seven
  symbols bridges the first 20 bars and banks seven fills toward the
  8-trade guardrail.
- Every 12 bars from bar 20: rank by trailing 20-bar return, keep the
  top five clearing a +1.5% gate, sell the remainder first, then top
  leaders up toward 65%/5 of equity each on the following bar, never
  beyond the 25% single-name cap.
- No leader clearing the gate means holding cash and aiming to lose
  less than buy-and-hold. No stop-loss, no clock, no randomness, no
  network, no environment access.

Local evidence on the dev window (136 bars, 17 cold-start 72h windows,
approximate fills): median -$21, mean -$36, beat buy-and-hold 14/17,
minimum 14 trades, worst drawdown 2.2%. Paper money only.

Dev-window grade (kit grader, process driver): net PnL -$138.16,
25 trades, max drawdown 1.38%, valid, no rejected orders.
