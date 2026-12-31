# dsh-token-bar

[![npm](https://img.shields.io/npm/v/dsh-token-bar.svg)](https://www.npmjs.com/package/dsh-token-bar)
[![MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

A **persistent token usage strip** and an expandable **detail panel** for the [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) Web UI. The strip rides each completed reply's own icon row — the line that carries copy / branch / usage / timestamp — and draws that turn's cache structure as a segmented bar: grey for uncached input, yellow for cache read, green for output, and an optional blue fourth slice for cache write, followed by an always-on legend with percentages. Hovering, keyboard-focusing or clicking the whole capsule opens a panel with the model vendor's pixel mark, a Token / cost switch and detailed statistics.

![Together in one frame: the expanded Token detail panel above the usage strip, which stays open and keyboard-focused (tinted fill with a blue focus ring). No chat content](docs/screenshot-open.png)

![The usage strip in a reply's icon row: grey = uncached input, yellow = cache read, green = output, followed by a legend with each share](docs/screenshot-turn-bar.png)

![Turn detail panel: vendor pixel mark, model and provider, segmented bar, per-row token counts, cache rate, total, tok/s, TTFT and statistics scope selector](docs/screenshot-panel.png)
![Cost view: peak/off-peak rates, per-row cost, average unit price, total and currency selector](docs/screenshot-cost.png)

**Dark theme**

![Dark-theme pair: the expanded Token detail panel and the usage strip with its blue focus ring](docs/screenshot-open-dark.png)

![The usage strip in dark theme](docs/screenshot-turn-bar-dark.png)

![The Token detail panel in dark theme](docs/screenshot-panel-dark.png)
![The cost view in dark theme](docs/screenshot-cost-dark.png)

*These eight showcase images cover the light and dark themes. Each was recomposed on a clean canvas from the plugin's real DOM and CSS at 2× resolution, with no chat text in the background.*

The plugin is presentation-only: no network access, no host routes, no session-log writes, and no modification of official package files. It stores only three display preferences in browser local storage (Token / cost view, display currency, statistics scope) — never session usage or a model memory. Zero runtime dependencies: one hand-written bundle that only borrows the platform-provided React.

> **1.0.0** — this page describes 1.0.0. The previous npm release is the 0.2.8 trial from 2026-12-31.

English | [中文](README.md)

---

## Why it exists

Mid-run, the questions you actually want answered are per-turn ones: was this turn served almost entirely from cache? Did a fat uncached prefix suddenly appear — usually a sign the prefix got invalidated and this turn will cost noticeably more? Is the output share behaving?

DSH already knows the answers: the usage bubble at the end of a reply shows the exact per-turn figures. The problem was never missing numbers — it is that numbers have to be read, and across a long conversation proportions have to be assembled in your head.

So the plugin draws them. The figures become one segmented strip with a written legend beside it — dot, name, percentage, always on screen. No hovering to learn what a colour means. When you want the numbers, speed or cost, open the panel.

## What it looks like, and why

**One fixed order**: grey (uncached input) → yellow (cache read) → green (output) → blue (cache write, optional). Strip and legend share that order, left to right from input to output.

**132px of track** is a compromise: narrower and several slices start crowding at their minimum widths; wider and the strip demands attention that belongs to the reply. **A 6px floor per slice**: any non-zero bucket draws at least six pixels, so a 0.1% output is still visible. There are no gaps between slices, so the last one is never clipped.

**The legend is always visible.** Hover is for extras, not for essentials. The button's accessible name includes this turn's bucket figures, cache rate and total.

**Type sits one notch below body copy** — `calc(var(--dsh-content-font-size-secondary, 13px) - 1px)` — and tracks the shell's font setting. Every colour comes from a `--dsw-*` theme token, so light and dark follow the shell. The strip is vertically centred in the icon row without stretching it.

The capsule is a button: hovering, focusing or clicking opens the turn's details, and a click does not toggle an already-open panel shut. While the panel is open, that Turn's whole icon row (the parent row) is kept visible even when the pointer enters the level-2 panel; after closing, the row returns to DSH's native hover/focus reveal. The panel is centred horizontally on the strip, prefers the space above it and flips below when needed; Escape (returning focus to the strip), an outside click, focus leaving or the pointer leaving after a short grace period closes it. Hover and the open state use DSH's subtle interactive fill; only keyboard focus keeps the theme focus ring.

The detail panel follows LobeHub: the header shows the **model vendor's pixel mark**, model name and provider beside a Token / cost switch; a shared thin strip and rows for uncached input / cache read / output / cache write (dot, name, value) sit above a fixed four-row summary: cache rate, total, tok/s and TTFT. The two speed figures come from this turn's `useTrajectory` data and carry question-mark help bubbles; they show `—` when data is not ready.

The cost view replaces total tokens with money and shows per-million peak/off-peak or standard rates, an average unit price (hover/focus explains “average price per million tokens”) and a hand-maintained price-table footnote. Each rate has its own icon and a hover/focus bubble such as “Cache input $0.006/M”. Models without configured rates show only “pricing not configured”; mixed-model turns explain why one rate cannot price them instead of inventing a figure.

> Cache write is an optional fourth slice. Current routes report it as 0, so it stays out of the strip and legend; if a provider does report cache writes, it appears as a blue fourth slice in the strip, legend and detail rows, and the total stays complete. Gemini does not report cache writes — a protocol difference, not a missing bucket.

### Vendor pixel marks

The panel avatar follows the model route actually used in the turn. Fourteen mainstream vendors are included: DeepSeek, OpenAI, Anthropic Claude, Google Gemini, xAI (Grok), Moonshot Kimi, Alibaba Qwen, Zhipu GLM, MiniMax, ByteDance Doubao, Baidu Ernie, Tencent Hunyuan, Mistral AI and Meta Llama. A model reached through a third-party gateway is still attributed to its model vendor; if a turn switched models, the most recent route wins. Unknown vendors, empty routes or legacy hosts without route data fall back to a neutral star.

These are not assets shipped by the vendors. Each mark is extracted from the official vector logo in [LobeHub Icons](https://github.com/lobehub/lobe-icons) (MIT; trademarks remain with their owners), then resampled into an inline **64×64 pixel-grid** SVG. The pixel style is the plugin's own visual language, not an official vendor icon. No remote image is downloaded, and the model a session used is never written to storage.

### Statistics scope: this turn / session average

The Token view has a statistics-scope selector in its footer with the labels **本轮会话统计** (this turn) and **会话平均统计** (session average). It affects only tok/s and TTFT:

- **This turn**: only the current Turn. tok/s is output tokens of settled steps divided by the sum of generation time *after the first token* — weighted by generation time and excluding tool waits. TTFT is the time from the request to the first token in the first timed model step. The help bubbles say “本轮生成的平均速度” and “本轮从发起请求到收到首个 token 的时间”.
- **Session average**: all timed Turns in the session. tok/s is total generated tokens over total generation time (time-weighted, not an arithmetic mean of per-turn speeds); TTFT is the arithmetic mean of timed Turns' TTFTs. Turns without timing stay out of the denominator.

The two definitions differ, so the session average can differ from DSH's own `sessionStats`: token-bar includes only Turns for which it can obtain complete timing, and averages TTFT over timed Turns. The choice is persisted (`dsh-token-bar.stats-scope`) and synchronised across mounted strips. The cost view shows tok/s and TTFT for the active scope but has no duplicate scope selector. With no data, both show `—`.

### Cost and peak/off-peak pricing

The price table lives in `PRICE_TABLES` at the top of `client.js`, quoted per million tokens in the table's native currency. Only verified official prices are included. Today that means DeepSeek's China models in CNY (source: DeepSeek pricing docs, checked 2026-12-31):

| Model | Peak input / cache read / output | Off-peak input / cache read / output |
|---|---|---|
| DeepSeek V4 Pro | ¥9.00 / ¥0.30 / ¥27.00 | ¥4.50 / ¥0.15 / ¥13.50 |
| DeepSeek V4.1 Flash (aliases deepseek-flash, deepseek-v4-flash) | ¥2.00 / ¥0.04 / ¥8.00 | ¥1.00 / ¥0.02 / ¥4.00 |

Peak hours are **Beijing time**: Monday–Friday 09:00–12:00 and 14:00–18:00, excluding statutory holidays. Everything else (weekends and public holidays) is off-peak at half the peak price. The slot is chosen from the **start time of the Turn's first model step**, not the Turn submission time — a long tool run before the model starts must not move billing into peak hours. The 2026 and 2027 Chinese holiday schedules are checked; an unchecked year or missing timing falls back to a conservative peak-price estimate and says “时段未知” in the footnote. Unverified prices are never invented: the USD native table is still empty, and an unlisted model displays “定价未配置”.

Ten display currencies are offered in ISO-code order: AUD, CAD, CNY, EUR, GBP, HKD, JPY, KRW, SGD and USD. Switching converts rates, help bubbles, row costs, the average unit price, the total and the footnote with the **fixed (non-live) rates** in `CURRENCIES`, and synchronises other mounted strips. The footnote distinguishes “人民币高峰价估算” from “人民币高峰价 · 固定汇率换算” and similar sources. On first use with no saved choice, the currency follows the page language/region (zh-CN → CNY, zh-HK → HKD, ja-JP → JPY, de-DE → EUR, en-US → USD) and falls back to CNY when unknown; a derived value is not written to storage, while an explicit choice is saved under `dsh-token-bar.cost-currency`. The Token / cost view is likewise a shared persisted preference (`dsh-token-bar.view-mode`), defaulting to Token.

If a model appears both under its canonical key and an alias, both resolve to one price record and are never double-counted. A turn spanning different priced models cannot be represented by one rate and the panel says so explicitly.

## Where the numbers come from

The strip reads `tokenUsage` from this turn's `turn-tail` location data — **this turn's** accounting, the same source the shipped per-turn popover prints, never the session-wide projection. The session total answers “how much have I spent?”; the per-turn figure answers “what just happened?” — and only the second tells you which turn invalidated your prefix.

The `conversation.chat.assistant-actions` slot hands the component a **message id** and nothing else, so the component walks back through `useChat`. Every completed Turn publishes a `turn-tail` carrying its own `tokenUsage`. Once found, the index registers **every** reply of that turn — the conversation nodes name all its assistant messages. Drop a steering message mid-run and the turn does not end; it takes the new instruction and keeps going, leaving several replies inside one turn. Now every reply of the turn carries the **same** accounting, matching the shipped popover wherever you look. `useChat` ships on the session standard kit, so nothing extra needs to be injected.

tok/s and TTFT come from step timing and per-step usage in the session trajectory, aggregated per Turn. All four protocols (OpenAI Chat Completions, OpenAI Responses, Anthropic Messages and Gemini API) feed the same DSH Turn data. End-to-end mock coverage exercised five turns per protocol plus mid-session switches and found no statistics compatibility defect; Gemini's missing cache-write field is a protocol difference.

**Missing-usage fallback**: DSH's `deriveTurnTokenUsage` drops a Turn's official `tokenUsage` when any attempt in it finishes without reporting usage (for example an image-offload retry failing). When the official value is absent, the plugin sums the per-step assistant usage of finalized attempts in that closed Turn and keeps usable model routes; if any row is malformed, the whole Turn is withheld rather than guessed. This only restores the plugin's own display. It does not change official packages or bring back the official usage bubble.

Credit to [dsh-token-counter](https://github.com/OkliaoliO/dsh-token-counter) for the implementation reference.

## Install

Published to npm: [dsh-token-bar](https://www.npmjs.com/package/dsh-token-bar)

```sh
# from npm into the DSH web profile (recommended)
dsh plugin --profile web add dsh-token-bar
```

Only `dsh plugin ... add` registers the plugin in the profile; plain `npm i dsh-token-bar` just installs a dependency and does not enable it.

Point it at a local directory while developing:

```sh
dsh plugin --profile web add /path/to/dsh-token-bar
```

Restart `dsh web` afterwards for it to take effect. Uninstall with `dsh plugin --profile web remove dsh-token-bar`.

## Compatibility

| Component | Supported |
|---|---|
| DSH | `>=0.2.0-rc.1 <0.3.0-0 \|\| >=0.3.0-rc.2 <0.4.0-0 \|\| >=0.4.0-rc.2 <0.5.0-0`, tested on `0.2.0-rc.2` and `0.4.0-rc.2`; client APIs checked against `0.3.0-rc.2` |
| Node.js | `>=20` |
| UI | DSH Web (requires the `conversation.chat.assistant-actions` slot) |
| OS | macOS / Linux / Windows (pure JavaScript) |

## Development

```sh
npm run check   # syntax
npm test        # pure helpers + render
```

Without a `verify-module.js` in the workspace, `npm test` verifies the **source** `client.js`. To verify the build the browser actually receives, snapshot it from a running `dsh web` and run again:

```sh
node scripts/snapshot-bundle.mjs "http://127.0.0.1:3080/?token=<token printed at startup>"
npm test        # with verify-module.js present, tests the served bundle instead
```

Delete `verify-module.js` to go back to testing the source. Remove a stale snapshot after editing the source, or the tests will keep checking the old build.

### Pushing when github.com is unreachable

If `github.com:443` refuses connections from your network but `api.github.com` works, push through the REST API:

```sh
node scripts/push-via-api.mjs <owner>/<repo> --dry-run   # see what would go
node scripts/push-via-api.mjs <owner>/<repo>             # actually push
```

It replays local history as blobs → trees → commits, then points the branch at the **remotely created** commit — API-created SHAs differ from local ones, so a mismatched `git log` is expected.

## Restyling and price tables

No settings UI; the knobs live at the top of `client.js`:

| Constant | Role |
|---|---|
| `BUCKETS` | slice definitions (order, names, colours) |
| `MIN_SEGMENT_PX` | minimum slice width, default `6` |
| `TRACK_PX` | track width, default `132` |
| `FONT_SIZE` | type size, default one notch below body copy |
| `VENDOR_ICONS` | 14 vendors' 64×64 pixel matrices and palettes |
| `PRICE_TABLES` | verified peak/off-peak or standard rates (per million tokens, native currency) |
| `CURRENCIES` | ten display currencies and their fixed rates |

## Known limits

- Completed (`turn/end`) turns only; the turn currently streaming gets its strip when it finishes. Every reply of a completed turn — including the one before a mid-turn steering message — carries the same per-turn strip; a turn aborted without a durable closing message id (a fallback assembled from stream chunks) can still render none.
- **The parent row stays visible while its panel is open.** Upstream always shows only the newest reply's icon row and reveals earlier ones on hover or focus. The plugin overrides that fade only while the Token bar panel is expanded (`aria-expanded="true"`), on that Turn's `data-clock="end"` actions row — so moving the pointer into the level-2 panel, currency menu or scope menu no longer hides the icon row it belongs to. After closing, the row returns to the native hover/focus reveal; other historical Turns and the user bubble are untouched.
- **Speed is an aggregate whose definition depends on the scope.** This-turn statistics cover the Turn's multiple generation steps, combining post-first-token generation time weighted by output; session averages aggregate time-weighted generation and mean TTFT over timed Turns. Neither counts waiting between steps as generation time. Untimed Turns are excluded.
- **Cost is an estimate.** It depends on the hand-maintained `PRICE_TABLES` and fixed `CURRENCIES` rates, not a live bill. Years without checked holiday data fall back to a conservative peak estimate, labelled in the footnote. Gemini does not report cache writes, and turns where the upstream reports no usage at all cannot be reconstructed.
- When official `tokenUsage` is missing, the fallback sums only finalized steps with valid usage; a Turn with incomplete step data still shows no strip.
- It relies on the official `turn-tail` and trajectory shapes; a change there needs a matching update here.
- No settings UI — restyling or updating prices means editing the source (all knobs live at the top of the file).

## License

MIT
