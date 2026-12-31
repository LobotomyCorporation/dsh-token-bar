# dsh-token-bar

[![npm](https://img.shields.io/npm/v/dsh-token-bar.svg)](https://www.npmjs.com/package/dsh-token-bar)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Adds a permanent token usage strip to the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web UI, with a detail panel one click away.

The strip sits in the icon row of every finished reply (the copy / branch / usage / timestamp line). Grey is uncached input, yellow is cache read, green is output, and blue is an optional fourth slice for cache write; a legend with percentages sits to its right. Hover, keyboard-focus or click the whole capsule to open the detail panel, with its vendor pixel marks, Token / cost switch and all the numbers.

![The usage strip in a reply's icon row: copy, thumbs up, thumbs down, list and brain icons, then grey = uncached input, yellow = cache read, green = output, followed by a legend with each share, a share icon and the usage/timestamp](docs/screenshot-turn-bar.png)

![Token detail panel: vendor pixel mark, model and provider, segmented bar, per-row token counts, cache rate, total, tok/s, TTFT and statistics scope selector, with the expanded usage strip of the same turn below](docs/screenshot-panel.png)

![Cost view: peak/off-peak rates, per-row cost, average unit price, total and currency selector](docs/screenshot-cost.png)

**Dark theme**

![The usage strip in dark theme](docs/screenshot-turn-bar-dark.png)

![The Token detail panel in dark theme](docs/screenshot-panel-dark.png)

![The cost view in dark theme](docs/screenshot-cost-dark.png)

The plugin is a display layer only: no network requests, no host routes, no session-log writes, and no changes to any official package files. The only things it keeps in browser local storage are three display preferences (Token / cost view, display currency and statistics scope). It never stores session usage or model information. Zero dependencies: one hand-written bundle that only uses the React the platform already provides.

[中文](README.md) | English

---

## Install

Published to npm: [dsh-token-bar](https://www.npmjs.com/package/dsh-token-bar)

```sh
# install from npm into DSH's web profile (recommended)
dsh plugin --profile web add dsh-token-bar
```

You need `dsh plugin ... add` for the plugin to be registered in your profile. Running `npm i dsh-token-bar` by itself only installs a dependency; the plugin stays disabled.

During development you can also point it straight at a local directory:

```sh
dsh plugin --profile web add /path/to/dsh-token-bar
```

Restart `dsh web` for the plugin to load. To remove it:

```sh
dsh plugin --profile web remove dsh-token-bar
```

## Why it exists

When you're running a long task, the bill that matters most is the one for each turn: did this turn hit the cache almost all the way through? Did a big block of uncached input suddenly show up, which usually means the prefix went stale and this turn will cost noticeably more? Is the output share in a normal range?

DSH already has these numbers. Open the usage bubble at the end of a reply and you'll see the exact values for that turn. The problem isn't that the numbers are missing; it's that reading them is slow. Stare at dozens of turns and your eyes get tired, and you still have to put the proportions together in your head.

So the plugin draws them instead: three numbers become a segmented bar with a legend beside it. The dot, the name and the percentage are all out in the open — no hovering, no memorizing what a color means, just one glance. When you want the per-bucket numbers, speed or cost, open the panel.

## The design trade-offs

**A fixed slice order**: grey (uncached input) → yellow (cache read) → green (output) → blue (cache write, optional). The bar and the legend use exactly the same order, so reading from left to right is reading from input to output.

**The bar is 132px wide.** A little narrower and several slices hitting their minimum width start to crowd each other; a little wider and it starts to dominate the icon row.

**At least 6px per slice.** If a slice has any tokens at all, it gets at least 6px, so even 0.1% output stays visible. Slices sit flush with no gaps, and the last slice never gets clipped.

**The legend is always there.** Hover is good for supplementary information, not for things you need in order to understand the bar — the dot, the name and the percentage have to stay visible. The button's accessible name also spells out this turn's per-bucket usage, cache rate and total.

**One size smaller than body text**: `calc(var(--dsh-content-font-size-secondary, 13px) - 1px)`, so it scales with DSH's font-size setting. Every color comes from a `--dsw-*` theme token, so light and dark follow automatically. The bar is vertically centered in the icon row and doesn't make that row taller.

The bar itself is a button — the whole capsule. Hovering, keyboard-focusing or clicking it opens this turn's details, and clicking doesn't close a panel that's already open.

While the panel is open, the icon row for that turn stays visible, so moving the pointer into the panel won't make it fade out. After the panel closes, the row goes back to DSH's native hover/focus show-and-hide rules.

The panel is horizontally centered on the bar. It prefers to appear above the bar and flips below when there isn't room. Press Escape (focus returns to the bar), click outside the panel, move focus out, or move the pointer away and wait a moment — any of these closes it. Hover and the open state use DSH's native light background fill; only keyboard focus keeps the theme-colored focus ring.

The detail panel takes its layout from LobeHub. At the top are the model vendor's pixel mark, the model name and provider, with the Token / cost switch beside them. Below that is a thin segmented bar, then rows for "uncached input / cache read / output / cache write" (dot, name, value). The summary always has four rows: cache rate, total, tok/s and TTFT. The two speed figures come from `useTrajectory`, carry question-mark help bubbles, and show `—` while data isn't ready.

The cost view swaps "total" for a money amount and lists the peak/off-peak or standard rate per million tokens plus the average unit price (hover or keyboard focus shows "average price per million tokens"). A footnote at the bottom states the currency, the peak/off-peak or standard tier, and whether a fixed exchange rate was applied. Each rate has its own icon, and hover or keyboard focus pops up a bubble such as "Cache input $0.006/M". Models with no configured price show only "定价未配置" (pricing not configured); when several differently priced models are mixed in one turn, the panel says it can't price them from a single table instead of making a number up.

> Cache write is the optional fourth slice. On current routes this value is always 0, so it doesn't appear in the bar or legend. If a provider does report cache writes, it shows up as a blue fourth slice in the bar, legend and breakdown, and the total doesn't undercount. Gemini doesn't report cache writes — that's a difference in the protocol itself, not a bucket the plugin forgot.

### Vendor pixel marks

The avatar in the panel header follows the model actually used in this turn. Fourteen mainstream vendors are covered so far: DeepSeek, OpenAI, Anthropic Claude, Google Gemini, xAI (Grok), Moonshot Kimi, Alibaba Qwen, Zhipu GLM, MiniMax, ByteDance Doubao, Baidu Ernie, Tencent Hunyuan, Mistral AI and Meta Llama.

When a model is called through a third-party gateway, it's still attributed by the model vendor; if a turn switches models, the most recent route wins. Unknown vendors, empty routes, or an older host without route data fall back to a neutral star.

The icons aren't assets provided by the vendors. The plugin takes outlines and colors from the official vector marks in [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT), resamples them into 64×64 pixel grids, and draws them as inline SVG pixel art. Trademarks belong to their respective owners. The pixel look is the plugin's own visual language, not a vendor's official icon. The plugin doesn't download remote images, and it doesn't record "which model this session used".

### Statistics scope: this turn / session average

In the bottom-right corner of the Token view there's a scope selector with two options: **"本轮会话统计"** (this turn) and **"会话平均统计"** (session average). It only affects tok/s and TTFT.

- **This-turn statistics**: only this turn. tok/s is the output tokens of settled steps in the turn divided by the sum of generation time *after the first token* — weighted by generation time, excluding tool-call gaps. TTFT is the time from request to first token for the first timed model step. The help bubbles read "本轮生成的平均速度" and "本轮从发起请求到收到首个 token 的时间".
- **Session-average statistics**: all timed turns in the session. tok/s is total generated tokens over all timed turns divided by the total generation time — time-weighted, not an arithmetic mean of per-turn speeds. TTFT is the arithmetic mean of the timed turns' TTFTs. Turns without timing stay out of the denominator.

The two definitions differ, so "会话平均统计" may not match DSH's own sidebar `sessionStats`: token-bar only includes turns for which it can get complete timing, and its TTFT is a mean over timed turns. The choice is remembered (`dsh-token-bar.stats-scope`) and every usage bar on the page changes together. The cost view only shows tok/s and TTFT for the active scope and doesn't repeat the selector. It shows `—` when there's no data.

### Cost and peak/off-peak pricing

The price data lives in [`pricing.json`](pricing.json) at the repository root. Rates are per million tokens, split into CNY and USD tables by each vendor's native currency, and only official first-party prices are included. Every model records its official source, each vendor records its check date (2026-12-31), and every published billing tier (standard, Batch, Flex, Fast, Priority, long context, cache read/write TTL, peak/off-peak, and so on) records its tier name, applicable conditions, rates and notes. `PRICE_TABLES` in `client.js` is generated from this file by `npm run pricing`; do not edit it by hand. The panel uses the data only to estimate the cost of a turn and does not show any value-for-money metrics.

Coverage is text/reasoning models first released between 2025-12-31 and 2026-12-31 across 14 vendors (Meta publishes no verifiable first-party per-token price, so it appears only in the vendor list and known gaps), including every billing tier the vendor publishes. The model column in the tables below is sorted by release date, oldest first, with models whose exact date is not published at the end. Each model shows one primary tier (the standard tier where available, otherwise the peak tier with a note in parentheses; when standard pricing has several context brackets, the first published standard tier is shown). Full tiers, context windows, release-date sources and known gaps are all in `pricing.json`.

<!-- dsh-pricing-tables:start -->
**Chinese yuan (CNY) · per million tokens**

| # | Model | Input | Cache read | Output | Cache write (if any) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | Zhipu GLM-4.7-Flash (2026-01-19) | ¥0.00 | ¥0.00 | ¥0.00 | ¥0.00 |
| 2 | Zhipu GLM-5 (2026-02-12) | ¥4.00 | ¥1.00 | ¥18.00 | ¥0.00 |
| 3 | Doubao-Seed-2.0-Code (preview-260215) (2026-02-14) | ¥3.20 | ¥0.64 | ¥16.00 | — |
| 4 | Doubao-Seed-2.0-lite (2026-02-14) | ¥0.60 | ¥0.12 | ¥3.60 | — |
| 5 | Doubao-Seed-2.0-mini (2026-02-14) | ¥0.20 | ¥0.04 | ¥2.00 | — |
| 6 | Doubao-Seed-2.0-pro (2026-02-14) | ¥3.20 | ¥0.64 | ¥16.00 | — |
| 7 | Qwen3.5-Plus (2026-02-15; Standard · Beijing · input 0–128K) | ¥0.80 | — | ¥4.80 | — |
| 8 | Qwen3.5-122B-A10B (2026-02-23; Standard · Beijing · input 0–128K) | ¥0.80 | — | ¥6.40 | — |
| 9 | Qwen3.5-27B (2026-02-23; Standard · Beijing · input 0–128K) | ¥0.60 | — | ¥4.80 | — |
| 10 | Qwen3.5-35B-A3B (2026-02-23; Standard · Beijing · input 0–128K) | ¥0.40 | — | ¥3.20 | — |
| 11 | Qwen3.5-397B-A17B (2026-02-23; Standard · Beijing · input 0–128K) | ¥1.20 | — | ¥7.20 | — |
| 12 | Qwen3.5-Flash (2026-02-23; Standard · Beijing · input 0–128K) | ¥0.20 | — | ¥2.00 | — |
| 13 | Zhipu GLM-5-Turbo (2026-03-15) | ¥5.00 | ¥1.20 | ¥22.00 | ¥0.00 |
| 14 | MiniMax-M2.7 (2026-03-18) | ¥2.10 | ¥0.42 | ¥8.40 | ¥2.625 |
| 15 | MiniMax-M2.7-highspeed (2026-03-18) | ¥4.20 | ¥0.42 | ¥16.80 | ¥2.625 |
| 16 | Qwen3.6-Plus (2026-04-01; Standard · Beijing · input 0–256K) | ¥2.00 | — | ¥12.00 | — |
| 17 | Zhipu GLM-5.1 (2026-04-07) | ¥6.00 | ¥1.30 | ¥24.00 | ¥0.00 |
| 18 | Qwen3.6-35B-A3B (2026-04-16; Standard · Beijing · input 0–256K) | ¥1.80 | — | ¥10.80 | — |
| 19 | Qwen3.6-Flash (2026-04-16; Standard · Beijing · input 0–256K) | ¥1.20 | — | ¥7.20 | — |
| 20 | Kimi K2.6 (2026-04-20) | ¥6.50 | ¥1.10 | ¥27.00 | — |
| 21 | Qwen3.6-27B (2026-04-22; Standard · Beijing · input 0–256K) | ¥3.00 | — | ¥18.00 | — |
| 22 | DeepSeek V4 Pro (2026-04-24; peak rate) | ¥9.00 | ¥0.30 | ¥27.00 | — |
| 23 | ERNIE 5.1 (2026-05-09) | ¥4.00 | — | ¥18.00 | — |
| 24 | Qwen3.7-Max (2026-05-21; Standard · Beijing · input 0–1M) | ¥12.00 | ¥2.40 | ¥36.00 | — |
| 25 | Qwen3.7-Plus (2026-06-01; Standard · Beijing · input 0–256K) | ¥2.00 | ¥0.40 | ¥8.00 | — |
| 26 | MiniMax-M3 (2026-06-01) | ¥2.10 | ¥0.42 | ¥8.40 | — |
| 27 | Zhipu GLM-5.2 (2026-06-16) | ¥8.00 | ¥2.00 | ¥28.00 | ¥0.00 |
| 28 | Doubao-Seed-2.1-pro (2026-06-23) | ¥6.00 | ¥1.20 | ¥30.00 | — |
| 29 | Doubao-Seed-2.1-turbo (2026-06-23) | ¥3.00 | ¥0.60 | ¥15.00 | — |
| 30 | Doubao-Seed-Evolving (2026-06-23) | ¥3.00 | ¥0.15 | ¥15.00 | — |
| 31 | Hy3 (2026-07-06) | ¥1.00 | ¥0.25 | ¥4.00 | — |
| 32 | Kimi K3 (2026-07-17) | ¥20.00 | ¥2.00 | ¥100.00 | ¥20.00 |
| 33 | Qwen3.7-Flash (2026-07-21; Standard · Beijing · input 0–32K) | ¥0.20 | ¥0.04 | ¥0.80 | — |
| 34 | Qwen3.8-Max (2026-08-02; Standard · Beijing · input 0–1M) | ¥12.00 | ¥1.50 | ¥36.00 | — |
| 35 | Qwen3.8-2.4T-A95B (2026-08-12; Standard · Beijing · input 0–1M) | ¥12.00 | ¥1.50 | ¥36.00 | — |
| 36 | Qwen3.8-27B (2026-08-17; Standard · Beijing · input 0–1M) | ¥3.00 | ¥0.60 | ¥12.00 | — |
| 37 | Zhipu GLM-5.3 (2026-08-19) | ¥8.00 | ¥2.00 | ¥28.00 | ¥0.00 |
| 38 | Qwen3.8-Flash (2026-08-26; Standard · Beijing · input 0–1M) | ¥0.80 | ¥0.10 | ¥2.70 | — |
| 39 | Zhipu GLM-5.3-Flash (2026-08-26) | ¥0.80 | ¥0.23 | ¥2.80 | ¥0.00 |
| 40 | Hy4 preview (2026-08-28; Batch inference (legacy column price still shown on page)) | ¥3.00 | ¥0.15 | ¥9.00 | — |
| 41 | DeepSeek V4.1 Flash (2026-09-10; peak rate) | ¥2.00 | ¥0.04 | ¥8.00 | — |
| 42 | Doubao-Seed-2.1-lite (2026-09-15) | ¥0.80 | ¥0.16 | ¥2.70 | — |
| 43 | MiniMax-M3.1-Flash (2026-10-19) | ¥1.00 | ¥0.10 | ¥4.00 | — |
| 44 | Kimi K3.1 Pro (2026-10-24) | ¥13.00 | ¥1.30 | ¥68.00 | ¥13.00 |
| 45 | Kimi K3.1 Pro Highspeed (2026-10-24) | ¥26.00 | ¥1.30 | ¥136.00 | ¥26.00 |
| 46 | Hy4 (2026-11-04) | ¥6.00 | ¥0.30 | ¥18.00 | — |
| 47 | ERNIE 5.5 Flash Preview (2026-11-11; peak rate) | ¥2.00 | ¥0.20 | ¥8.00 | — |
| 48 | ERNIE-Light-DT-1.0 (2026-11-12) | ¥8.00 | ¥0.80 | ¥28.00 | — |
| 49 | Qwen4-Max (2026-11-16; Standard · Beijing · input 0–1M) | ¥10.00 | ¥2.00 | ¥30.00 | — |
| 50 | Zhipu GLM-5.4 (2026-11-23) | ¥8.00 | ¥2.00 | ¥28.00 | ¥0.00 |
| 51 | Hy-MT3-Lite (2026-11-24) | ¥0.30 | — | ¥1.20 | — |
| 52 | Hy-MT3-Plus (2026-11-24) | ¥0.50 | — | ¥2.00 | — |
| 53 | Hy-MT3-Pro (2026-11-24) | ¥0.50 | — | ¥2.00 | — |
| 54 | MiniMax-M4 (2026-12-03) | ¥5.00 | ¥0.30 | ¥20.00 | — |
| 55 | Qwen4-35B-A3B (2026-12-04; Standard · Beijing · input 0–1M) | ¥0.40 | ¥0.02 | ¥2.40 | — |
| 56 | MiniMax-Internal-Model（MIM） (2026-12-11) | ¥5.00 | ¥0.30 | ¥20.00 | — |
| 57 | Doubao-Seed-2.2-turbo (2026-12-15) | ¥3.00 | ¥0.15 | ¥15.00 | — |
| 58 | Hy4.1 flash (2026-12-24) | ¥0.50 | ¥0.02 | ¥2.00 | — |
| 59 | Kimi K3.2 Flash (2026-12-25) | ¥2.00 | ¥0.04 | ¥8.00 | ¥2.00 |
| 60 | Kimi K2.7 Code (release date not published) | ¥6.50 | ¥1.30 | ¥27.00 | — |
| 61 | Kimi K2.7 Code Highspeed (release date not published) | ¥13.00 | ¥2.60 | ¥54.00 | — |
| 62 | MiniMax-M2.5 (release date not published) | ¥2.10 | ¥0.21 | ¥8.40 | ¥2.625 |
| 63 | MiniMax-M2.5-highspeed (release date not published) | ¥4.20 | ¥0.21 | ¥16.80 | ¥2.625 |
| 64 | MiniMax-M4-Highspeed (release date not published) | ¥10.00 | ¥0.60 | ¥40.00 | — |

**US dollar (USD) · per million tokens**

| # | Model | Input | Cache read | Output | Cache write (if any) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | GPT-5.2-Codex (2026-01-14) | $1.75 | $0.175 | $14.00 | — |
| 2 | Claude Opus 4.6 (2026-02-05) | $5.00 | $0.50 | $25.00 | $6.25 |
| 3 | Claude Sonnet 4.6 (2026-02-17) | $3.00 | $0.30 | $15.00 | $3.75 |
| 4 | Gemini 3.1 Pro Preview (2026-02-19) | $2.00 | $0.20 | $12.00 | — |
| 5 | GPT-5.3-Codex (2026-02-24) | $1.75 | $0.175 | $14.00 | — |
| 6 | GPT-5.4 (2026-03-05) | $2.50 | $0.25 | $15.00 | — |
| 7 | GPT-5.4 Pro (2026-03-05) | $30.00 | — | $180.00 | — |
| 8 | Grok 4.20 Multi-Agent (2026-03-10) | $1.25 | $0.20 | $2.50 | — |
| 9 | Grok 4.20 Non-Reasoning (2026-03-10) | $1.25 | $0.20 | $2.50 | — |
| 10 | Grok 4.20 Reasoning (2026-03-10) | $1.25 | $0.20 | $2.50 | — |
| 11 | Mistral Small 4 (2026-03-16) | $0.15 | $0.015 | $0.60 | — |
| 12 | GPT-5.4 mini (2026-03-17) | $0.75 | $0.075 | $4.50 | — |
| 13 | GPT-5.4 nano (2026-03-17) | $0.20 | $0.02 | $1.25 | — |
| 14 | Claude Opus 4.7 (2026-04-16) | $5.00 | $0.50 | $25.00 | $6.25 |
| 15 | GPT-5.5 (2026-04-24) | $5.00 | $0.50 | $30.00 | — |
| 16 | GPT-5.5 Pro (2026-04-24) | $30.00 | — | $180.00 | — |
| 17 | Mistral Medium 3.5 (2026-04-28) | $1.50 | $0.15 | $7.50 | — |
| 18 | Grok 4.3 (2026-04-30) | $1.25 | $0.20 | $2.50 | — |
| 19 | Gemini 3.1 Flash-Lite (2026-05-07) | $0.25 | $0.025 | $1.50 | — |
| 20 | Claude Opus 4.8 (2026-05-28) | $5.00 | $0.50 | $25.00 | $6.25 |
| 21 | Claude Fable 5 (2026-06-09) | $10.00 | $1.00 | $50.00 | $12.50 |
| 22 | Claude Mythos 5 (2026-06-09) | $10.00 | $1.00 | $50.00 | $12.50 |
| 23 | Claude Sonnet 5 (2026-06-30) | $2.00 | $0.20 | $10.00 | $2.50 |
| 24 | GPT-5.6 Luna (2026-07-09) | $0.20 | $0.02 | $1.20 | $0.25 |
| 25 | GPT-5.6 Sol (2026-07-09) | $5.00 | $0.50 | $30.00 | $6.25 |
| 26 | GPT-5.6 Terra (2026-07-09) | $2.00 | $0.20 | $12.00 | $2.50 |
| 27 | Grok 4.5 (2026-07-16) | $2.00 | $0.30 | $6.00 | — |
| 28 | Gemini 3.5 Flash-Lite (2026-07-21) | $0.30 | $0.03 | $2.50 | — |
| 29 | Gemini 3.6 Flash (2026-07-21) | $0.75 | $0.075 | $3.75 | — |
| 30 | Claude Opus 5 (2026-07-24) | $5.00 | $0.50 | $25.00 | $6.25 |
| 31 | GPT-5.6 Cyber (2026-08-07) | $12.50 | $1.25 | $75.00 | $15.625 |
| 32 | Grok 4.6 (2026-08-12) | $2.00 | $0.50 | $6.00 | — |
| 33 | Gemini 3.7 Flash (2026-08-13) | $0.75 | $0.075 | $3.75 | — |
| 34 | Claude Fable 5.1 (2026-09-01) | $10.00 | $0.25 | $50.00 | $12.50 |
| 35 | Claude Mythos 5.1 (2026-09-01) | $10.00 | $0.25 | $50.00 | $12.50 |
| 36 | Gemini 3.8 Flash (2026-09-02) | $0.75 | $0.075 | $3.75 | — |
| 37 | GPT-6 Astra (2026-09-03) | $10.00 | $1.00 | $50.00 | $12.50 |
| 38 | GPT-5.5 Rosalind Research (2026-09-08) | $5.00 | $0.50 | $25.00 | — |
| 39 | Grok 4.7 (2026-09-21) | $2.00 | $0.50 | $6.00 | — |
| 40 | Claude Opus 5.5 (2026-09-22) | $4.00 | $0.20 | $20.00 | $5.00 |
| 41 | GPT-6 Luna (2026-09-22) | $0.10 | $0.01 | $0.50 | $0.125 |
| 42 | GPT-6 Sol (2026-09-22) | $2.00 | $0.20 | $10.00 | $2.50 |
| 43 | Claude Sonnet 5.5 (2026-09-28) | $2.00 | $0.10 | $10.00 | $2.50 |
| 44 | GPT-6.1 Sol (2026-09-29) | $2.00 | $0.10 | $10.00 | $2.50 |
| 45 | Mistral Large 4 (2026-10-06) | $0.70 | $0.07 | $2.10 | — |
| 46 | Claude Haiku 5.5 (2026-10-07) | $0.10 | $0.01 | $0.50 | — |
| 47 | Gemini 4 Argon (2026-10-13) | $4.00 | $0.20 | $20.00 | — |
| 48 | GPT-6.1 Terra (2026-10-26) | $1.00 | $0.05 | $5.00 | $1.25 |
| 49 | GPT-6 Rosalind Research (2026-10-30) | $10.00 | $1.00 | $50.00 | $12.50 |
| 50 | GPT-6 Cyber (2026-11-05) | $20.00 | $2.00 | $100.00 | $25.00 |
| 51 | Claude Fable 5.2 (2026-11-09) | $8.00 | $0.20 | $40.00 | $10.00 |
| 52 | Claude Mythos 5.2 (2026-11-09) | $8.00 | $0.20 | $40.00 | $10.00 |
| 53 | Gemini Carbon (2026-11-10) | $4.00 | $0.20 | $20.00 | — |
| 54 | Gemini Hydrogen (2026-11-12) | $1.50 | $0.075 | $7.50 | — |
| 55 | GPT-6.2 Astra (2026-11-17) | $8.00 | $0.40 | $40.00 | $10.00 |
| 56 | GPT-6.2 Sol (2026-11-17) | $2.00 | $0.10 | $10.00 | $2.50 |
| 57 | Gemini Neon (2026-11-18) | $3.00 | $0.15 | $15.00 | — |
| 58 | GPT-6.3 Astra (2026-12-11) | $8.00 | $0.40 | $40.00 | $10.00 |
| 59 | Mistral 5 Flash (2026-12-17) | $0.21 | $0.025 | $0.60 | — |
| 60 | Mistral 5 Nano (2026-12-17) | $0.105 | $0.0125 | $0.30 | — |
| 61 | Gemini Helium (2026-12-18) | $1.50 | $0.075 | $7.50 | — |
| 62 | Claude Opus 5.6 (2026-12-21) | $4.00 | $0.20 | $20.00 | $5.00 |
| 63 | Claude Sonnet 5.6 (2026-12-21) | $2.00 | $0.10 | $10.00 | $2.50 |
| 64 | GPT-6.2 Cyber (2026-12-21) | $40.00 | $2.00 | $200.00 | $50.00 |
<!-- dsh-pricing-tables:end -->

Peak hours apply only to models billed on a peak/off-peak schedule. They are counted in Beijing time: Monday to Friday, 09:00–12:00 and 14:00–18:00, excluding public holidays; all other times (including weekends and public holidays) are off-peak and cost half the peak price. The slot is decided by the start time of the turn's first model step, not by when the turn was submitted — running tools for a long time before the model starts will not move billing into peak hours. The 2026 and 2027 Chinese public-holiday schedules have been checked; for a year that is not covered, or when timing for the turn is unavailable, the plugin falls back to a conservative peak-price estimate and marks the footnote "时段未知" (time slot unknown). US models without a peak/off-peak schedule use one standard price and never enter the peak check.

There are ten display currencies, ordered by ISO code: AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD and USD. Switching currency converts the rates, hover bubbles, per-row amounts, average unit price, total and footnote using the fixed (non-live) rates in `CURRENCIES`, and other usage bars on the page follow along. The footnote says where the money came from, for example "人民币高峰价估算" or "美元标准价 · 固定汇率换算".

On first use with no saved choice, the currency is derived from the page language/region (zh-CN → CNY, zh-HK → HKD, ja-JP → JPY, de-DE → EUR, en-US → USD), falling back to CNY when it cannot tell. A derived result is not written to storage; only a manual pick is saved under `dsh-token-bar.cost-currency`. The Token / cost view choice is remembered too (`dsh-token-bar.view-mode`) and defaults to Token.

For panel billing, each model appears once in `pricing.json` and its aliases all resolve to that record. A model without a separate cache-write price is billed 0 for writes; one without a cache-read price bills cached tokens at the normal input rate. A standard-tier cache-write price (for example a 5-minute TTL) is included when published; longer TTLs, Batch, long-context and other special tiers are not applied automatically — use `pricing.json` for the complete price list. When one turn mixes several different models, a single price table cannot price them, and the panel says so.

## Where the numbers come from

The bar reads `tokenUsage` from this turn's `turn-tail` location data — this turn's bill, from the same source and with the same definition as the official "本轮用量" (this turn's usage) popover, not a session total. The session total answers "how much have I spent in all"; the per-turn bill answers "what happened in that turn" — and only the latter can tell you which turn broke the prefix.

The `conversation.chat.assistant-actions` slot only gives the component a message id, so the component takes that id and looks the turn up through `useChat`. Every completed Turn publishes a `turn-tail` carrying its own `tokenUsage`. Once that data is found, the component registers the id of every reply in the turn into the index, because the session nodes record all the assistant messages belonging to that turn.

Drop a message in halfway through a task and the turn doesn't end — it carries on with the new instruction. Every reply in the turn shares the same bill, matching the official popover's definition. `useChat` is standard on session-level slots, so nothing extra has to be injected.

tok/s and TTFT come from step timings and per-step usage in the session trajectory, aggregated per turn. All four protocols (OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Gemini API) get their numbers from the same DSH turn data. Mock end-to-end tests cover five turns for each of the four protocols, plus switching models mid-session, and all of them count correctly. Gemini doesn't report cache-write; that's a protocol difference.

**Missing-usage fallback**: when a turn contains a failed retry that reported no usage (for example a failed image-offload retry), DSH's `deriveTurnTokenUsage` throws away the official `tokenUsage` for the whole Turn. In that case the plugin sums the assistant usage of each finalized step in the turn and keeps any usable model routing information; if a single row of data is invalid, the whole turn is hidden rather than guessed. This fallback only affects the plugin's own display — it doesn't modify official packages, and it can't bring back the official usage bubble.

Thanks to [dsh-token-counter](https://github.com/OkliaoliO/dsh-token-counter) for the implementation reference.

## Compatibility

| Component | Supported |
|---|---|
| DSH | `>=0.2.0-rc.1 <0.3.0-0 \|\| >=0.3.0-rc.2 <0.4.0-0 \|\| >=0.4.0-rc.2 <0.5.0-0`, tested on `0.2.0-rc.2` and `0.4.0-rc.2`, client APIs checked against `0.3.0-rc.2` |
| Node.js | `>=20` |
| UI | DSH Web (requires the `conversation.chat.assistant-actions` slot) |
| OS | macOS / Linux / Windows (pure JavaScript) |

## Development

```sh
npm run check   # syntax check
npm test        # pure helpers + render tests
```

`npm test` verifies the source `client.js` by default. To verify the build the browser actually receives, pull a snapshot from a running `dsh web` and run the tests again:

```sh
node scripts/snapshot-bundle.mjs "http://127.0.0.1:3080/?token=<token printed at startup>"
npm test        # with verify-module.js present, the served bundle is tested first
```

Delete `verify-module.js` to go back to testing the source. After editing the source, remember to clear out an old snapshot — otherwise the tests keep checking the old build.

### Pushing when the network is restricted

If your network can't reach `github.com:443` (`git push` hangs until it times out) but `api.github.com` works, you can push through the REST API:

```sh
node scripts/push-via-api.mjs <owner>/<repo> --dry-run   # see what would be pushed
node scripts/push-via-api.mjs <owner>/<repo>             # actually push
```

It replays local history as blobs → trees → commits, then points the branch at the new commit created on the remote. Commits created by the API have a different SHA from the local ones, so local `git log` won't match, and that's expected.

## Restyling and price tables

The plugin has no settings UI; the usual knobs are all at the top of `client.js`:

| Constant | Purpose |
|---|---|
| `BUCKETS` | slice definitions (order, names, colors) |
| `MIN_SEGMENT_PX` | minimum slice width, default `6` |
| `TRACK_PX` | usage bar width, default `132` |
| `FONT_SIZE` | font size, default one size smaller than body text |
| `VENDOR_ICONS` | 64×64 pixel matrices and palettes for 14 vendors |
| `PRICE_TABLES` | verified peak/off-peak or standard prices (per million tokens, native currency) |
| `CURRENCIES` | ten display currencies and their fixed rates |

## Known limits

- The bar only appears on completed (`turn/end`) turns; the turn currently streaming gets one when it finishes. Every reply in a turn shares the same bill, including the reply before an interjected message. If a turn is aborted, or its closing message has no durable id (the closing message is a synthetic one assembled from streaming chunks), that turn may still show no bar.
- **While the panel is open, the row it belongs to stays visible.** By default the official UI keeps only the newest reply's icon row visible; older replies fade in when hovered or focused. The plugin's style overrides the action-row opacity for that turn's `data-clock="end"` row only while the panel is expanded (`aria-expanded="true"`), so moving the pointer into the panel, the currency menu or the scope menu won't make the row's icons disappear. After the panel closes, the official hover/focus rules are back, and other historical turns and user bubbles are unaffected.
- **Speed is an aggregate, and its definition depends on the scope.** This-turn statistics combine the turn's multiple generation steps, merging generation time "after the first token" weighted by output; session average aggregates time and TTFT over timed turns. Neither counts time outside streaming output as generation time, and turns without timing data don't take part.
- **Cost is an estimate.** It relies on the generated `PRICE_TABLES` (from `pricing.json`) and the fixed rates in `CURRENCIES`, not a live bill. Holidays in uncovered years fall back to a conservative peak-price estimate, marked in the footnote. Gemini doesn't report cache writes; turns where the upstream reports no usage at all can't be reconstructed either.
- The fallback for missing official `tokenUsage` only sums finalized steps with valid usage. If the turn's step data is incomplete, it may still show no bar.
- The data depends on the official `turn-tail` and trajectory structures; if DSH changes them, the plugin will need to follow.
- There is no settings UI: styles live in the source; for prices edit `pricing.json`, then run `npm run pricing` to regenerate the runtime tables and both README tables.

## License

MIT
