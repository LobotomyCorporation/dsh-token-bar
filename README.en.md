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

The price data lives in [`pricing.json`](pricing.json) at the repository root. Rates are per million tokens, split into CNY and USD tables by each vendor's native currency, and only official first-party prices are included. It currently covers 14 vendors, 128 models and 862 billing tiers (CNY 64 models / 263 tiers; USD 64 / 599). Every model records its official source, each vendor records its check date (2026-12-31), each tier records its name, applicable conditions, rates and notes, and unresolved items are listed in `pricing.json`'s `gaps` (104 entries). Meta publishes no verifiable first-party per-token price, so it appears only in the vendor list and known gaps. The panel uses the data only to estimate the cost of the current Turn and does not show any value-for-money metrics.

`PRICE_TABLES` in `client.js` is generated from `pricing.json` by `npm run pricing`; do not edit it by hand. `npm run check` also verifies that the generated rates and both README tables are current. Coverage is text/reasoning models first released between 2025-12-31 and 2026-12-31; the data also keeps Preview, retired and limited tiers still published by the vendor. The panel prices 127 models that have a standard tier or a complete peak/off-peak pair. Models with only legacy Batch or other non-standard tiers and no standard rate (such as Hy4 Preview) are not shipped, so a wrong tier is never applied.

The tables below list mainstream models only (`featured: true`): 20 CNY and 17 USD models. They are sorted by release date, oldest first, with models whose exact date is not published last. Each model shows one primary tier — the standard tier where available, otherwise the peak tier with a note in parentheses; when standard pricing has several context brackets, the first listed standard tier is shown. The rates are the official prices in each vendor's native currency. Full tiers, context windows, release-date sources and known gaps are all in `pricing.json`.

<!-- dsh-pricing-tables:start -->
**Chinese yuan (CNY) · per million tokens**

| # | Model | Input | Cache read | Output | Cache write (if any) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | DeepSeek V4 Pro (2026-04-24; peak rate) | ¥9.00 | ¥0.30 | ¥27.00 | — |
| 2 | ERNIE 5.1 (2026-05-09) | ¥4.00 | — | ¥18.00 | — |
| 3 | Qwen3.7-Plus (2026-06-01) | ¥2.00 | ¥0.40 | ¥8.00 | ¥2.50 |
| 4 | Doubao-Seed-2.1-pro (2026-06-23) | ¥6.00 | ¥1.20 | ¥30.00 | — |
| 5 | Kimi K3 (2026-07-17) | ¥20.00 | ¥2.00 | ¥100.00 | ¥20.00 |
| 6 | Qwen3.8-Max (2026-08-02) | ¥12.00 | ¥1.50 | ¥36.00 | ¥15.00 |
| 7 | Qwen3.8-Flash (2026-08-26) | ¥0.80 | ¥0.10 | ¥2.70 | ¥1.25 |
| 8 | Zhipu GLM-5.3-Flash (2026-08-26) | ¥0.80 | ¥0.23 | ¥2.80 | ¥0.00 |
| 9 | DeepSeek V4.1 Flash (2026-09-10; peak rate) | ¥2.00 | ¥0.04 | ¥8.00 | — |
| 10 | Doubao-Seed-2.1-lite (2026-09-15) | ¥0.80 | ¥0.16 | ¥2.70 | — |
| 11 | MiniMax-M3.1-Flash (2026-10-19) | ¥1.00 | ¥0.10 | ¥4.00 | — |
| 12 | Kimi K3.1 Pro (2026-10-24) | ¥13.00 | ¥1.30 | ¥68.00 | ¥13.00 |
| 13 | Hy4 (2026-11-04) | ¥6.00 | ¥0.30 | ¥18.00 | — |
| 14 | ERNIE 5.5 Flash Preview (2026-11-11; peak rate) | ¥2.00 | ¥0.20 | ¥8.00 | — |
| 15 | Qwen4-Max (2026-11-16) | ¥10.00 | ¥2.00 | ¥30.00 | ¥12.50 |
| 16 | Zhipu GLM-5.4 (2026-11-23) | ¥8.00 | ¥2.00 | ¥28.00 | ¥0.00 |
| 17 | MiniMax-M4 (2026-12-03) | ¥5.00 | ¥0.30 | ¥20.00 | — |
| 18 | Doubao-Seed-2.2-turbo (2026-12-15) | ¥3.00 | ¥0.15 | ¥15.00 | — |
| 19 | Hy4.1 flash (2026-12-24) | ¥0.50 | ¥0.02 | ¥2.00 | — |
| 20 | Kimi K3.2 Flash (2026-12-25) | ¥2.00 | ¥0.04 | ¥8.00 | ¥2.00 |

**US dollar (USD) · per million tokens**

| # | Model | Input | Cache read | Output | Cache write (if any) |
| ---: | --- | ---: | ---: | ---: | ---: |
| 1 | GPT-5.3-Codex (2026-02-24) | $1.75 | $0.175 | $14.00 | — |
| 2 | Mistral Small 4 (2026-03-16) | $0.15 | $0.015 | $0.60 | — |
| 3 | Grok 4.3 (2026-04-30) | $1.25 | $0.20 | $2.50 | — |
| 4 | Grok 4.5 (2026-07-16) | $2.00 | $0.30 | $6.00 | — |
| 5 | Gemini 3.8 Flash (2026-09-02) | $0.75 | $0.075 | $3.75 | — |
| 6 | Grok 4.7 (2026-09-21) | $2.00 | $0.50 | $6.00 | — |
| 7 | GPT-6 Luna (2026-09-22) | $0.10 | $0.01 | $0.50 | $0.125 |
| 8 | Mistral Large 4 (2026-10-06) | $0.70 | $0.07 | $2.10 | — |
| 9 | Claude Haiku 5.5 (2026-10-07) | $0.10 | $0.01 | $0.50 | $0.125 |
| 10 | GPT-6.1 Terra (2026-10-26) | $1.00 | $0.05 | $5.00 | $1.25 |
| 11 | Gemini Carbon (2026-11-10) | $4.00 | $0.20 | $20.00 | — |
| 12 | GPT-6.2 Sol (2026-11-17) | $2.00 | $0.10 | $10.00 | $2.50 |
| 13 | Gemini Neon (2026-11-18) | $3.00 | $0.15 | $15.00 | — |
| 14 | GPT-6.3 Astra (2026-12-11) | $8.00 | $0.40 | $40.00 | $10.00 |
| 15 | Gemini Helium (2026-12-18) | $1.50 | $0.075 | $7.50 | — |
| 16 | Claude Opus 5.6 (2026-12-21) | $4.00 | $0.20 | $20.00 | $5.00 |
| 17 | Claude Sonnet 5.6 (2026-12-21) | $2.00 | $0.10 | $10.00 | $2.50 |
<!-- dsh-pricing-tables:end -->

**Peak and off-peak pricing**

Peak/off-peak applies only to models whose official price itself differs between peak and off-peak. Each record follows its own `peakSchedule`, always in Beijing time (UTC+8):

- **DeepSeek V4 Pro and DeepSeek V4.1 Flash:** Monday to Friday 09:00–12:00 and 14:00–18:00 are peak, excluding Chinese statutory holidays. All other times (including weekends and public holidays) are off-peak at half the peak price.
- **ERNIE 5.5 Flash Preview:** every day 08:00–22:00 is peak and 22:00–08:00 the next morning is off-peak at half price; weekends and holidays remain peak during the daytime.
- All other models use a standard price and never enter the peak check.

The billing clock is the start time of the Turn's first timed model step (the Trajectory's `performance.startedAt`). If that is unavailable, it falls back to the Turn's start time (`startTime`), and only when both are missing is the time unknown. It is not the current system time: if the first model step starts after a long tool run and the Trajectory records that step start, that time is used instead of when the Turn was submitted. Checked Chinese public-holiday schedules for 2026 and 2027 are built in. When no time is available, or a China-holiday schedule needs an unlisted year, the plugin conservatively bills at peak and marks the footnote "时段未知" (time slot unknown). The model's peak/off-peak rule switches the unit rates, rate tooltips, cost and footnote together.

**Display currencies and fixed FX**

There are ten display currencies, ordered by ISO code: AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD and USD. Switching currency converts the rates, hover bubbles, per-row amounts, average unit price, total and footnote using the hand-maintained fixed (non-live) rates in `CURRENCIES` in `client.js` (for example, 1 USD = 7.2 CNY), and other usage bars on the page follow along. The footnote names where the money came from, for example "人民币高峰价估算" or "美元标准价 · 固定汇率换算"; "时段未知" is shown there too. The CNY and USD tables are each billed natively; conversion happens only for display.

**First-use currency and saved preferences**

On first use with no saved choice, the currency is derived from the document language (`document.documentElement.lang`, falling back to `navigator.language`). Region is checked first: AU→AUD, CA→CAD, CN→CNY, HK/MO→HKD, TW→CNY, SG→SGD, JP→JPY, KR→KRW, GB→GBP, US→USD, and the euro-area countries listed in the table→EUR. If the region is not mapped, the language decides: zh→CNY, ja→JPY, ko→KRW, en→USD, de/fr/it/es/pt/nl→EUR; otherwise it falls back to CNY. A derived result is not written to storage; only a manual pick is saved under `dsh-token-bar.cost-currency` and synchronised across tabs. The Token / cost view (`dsh-token-bar.view-mode`, default Token) and statistics scope (`dsh-token-bar.stats-scope`, default this Turn) are remembered and synchronised across tabs as well.

**Billing rules and limitations**

For panel billing, a model id and its aliases resolve to one record in `pricing.json`; different aliases of the same model are not treated as mixed models. The cache-read rate uses the primary tier's published rate, then the sibling 5-minute cache tier, and only then the normal input rate. The cache-write rate uses the primary tier, then the sibling 5-minute cache tier; when that tier's notes explicitly say it is billed at the normal/uncached input price (DeepSeek, Doubao and others), writes use the uncached input price; otherwise an unpublished write price is billed at 0. The 5-minute TTL cache-write price is included, while longer TTLs, Batch, long-context, regional, Fast/Flex/Priority and other special tiers are not applied automatically — see `pricing.json` for the complete price list.

DSH Turn usage provides token counts per bucket, not each request's input length, context bracket or service tier. The panel therefore bakes one primary tier per model, and models with tiered long-context rates or regional/service-tier surcharges may bill above or below the displayed estimate. When one Turn mixes several genuinely different models, a single price table cannot price them and the panel says so. Cost and average unit price are estimates; the vendor's own bill is authoritative. To update prices, edit `pricing.json`, run `npm run pricing` to regenerate `client.js` and both READMEs, then run `npm test` and `npm run check`.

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
